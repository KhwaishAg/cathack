"""
Full evaluation suite for the ETA prediction model (FR-08).

This is a standalone diagnostic script, not part of the running API -- it
answers "is this model actually good, and by how much" with real numbers,
rather than the earlier smoke-test-only checks (does it run, does SHAP sum
correctly). Run it directly: `python -m app.ml.evaluate`.

What it checks:
  1. Train-fit MAE/R2       -- how well the model fits data it DID see
  2. 5-fold CV MAE/R2       -- how well it generalizes to held-out data
  3. Overfitting gap        -- train vs CV MAE; a big gap means memorizing
  4. Baseline comparisons   -- is the model actually better than dumb
                               heuristics ("always predict estimated_time_min",
                               "always predict this task_type's average")?
  5. Residual breakdown     -- does error concentrate in specific task_types
                               or weather conditions, or is it roughly even?
"""
import numpy as np
import pandas as pd
from sklearn.model_selection import KFold
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.metrics import mean_absolute_error, r2_score

from app.database import SessionLocal
from app.models.models import Task

CAT_FEATURES = ["task_type", "weather", "operator_skill"]
NUM_FEATURES = ["machine_age_yrs"]
ALL_FEATURES = CAT_FEATURES + NUM_FEATURES


def load_data() -> pd.DataFrame:
    db = SessionLocal()
    try:
        tasks = db.query(Task).filter(Task.actual_time_min.isnot(None)).all()
        df = pd.DataFrame([{
            "task_type": t.task_type,
            "weather": t.weather,
            "operator_skill": t.operator_skill,
            "machine_age_yrs": t.machine_age_yrs,
            "estimated_time_min": t.estimated_time_min,
            "actual_time_min": t.actual_time_min,
        } for t in tasks])
        return df
    finally:
        db.close()


def make_pipeline() -> Pipeline:
    preprocessor = ColumnTransformer(
        transformers=[("cat", OneHotEncoder(handle_unknown="ignore"), CAT_FEATURES)],
        remainder="passthrough",
    )
    # Matches app/ml/eta_model.py's build_pipeline exactly -- keep these in
    # sync, or this script stops evaluating the model actually in use.
    model = GradientBoostingRegressor(
        n_estimators=150, max_depth=2, learning_rate=0.1, subsample=0.8, random_state=42,
    )
    return Pipeline([("preprocess", preprocessor), ("model", model)])


def train_fit_metrics(df: pd.DataFrame) -> dict:
    """How well the model fits data it DID see. High train performance with
    much worse CV performance (see below) is the signature of overfitting."""
    X, y = df[ALL_FEATURES], df["actual_time_min"]
    pipe = make_pipeline()
    pipe.fit(X, y)
    pred = pipe.predict(X)
    return {
        "mae": mean_absolute_error(y, pred),
        "r2": r2_score(y, pred),
    }


def cross_val_metrics(df: pd.DataFrame, n_splits=5) -> dict:
    """5-fold CV: the model never sees the fold it's scored on. This is the
    honest estimate of real-world performance, not train_fit_metrics."""
    X, y = df[ALL_FEATURES], df["actual_time_min"]
    kf = KFold(n_splits=n_splits, shuffle=True, random_state=42)
    maes, r2s = [], []
    for train_idx, test_idx in kf.split(X):
        pipe = make_pipeline()
        pipe.fit(X.iloc[train_idx], y.iloc[train_idx])
        pred = pipe.predict(X.iloc[test_idx])
        maes.append(mean_absolute_error(y.iloc[test_idx], pred))
        r2s.append(r2_score(y.iloc[test_idx], pred))
    return {
        "mae_mean": float(np.mean(maes)), "mae_std": float(np.std(maes)),
        "r2_mean": float(np.mean(r2s)), "r2_std": float(np.std(r2s)),
    }


def baseline_metrics(df: pd.DataFrame) -> dict:
    """
    Two dumb baselines the model needs to beat, or it isn't earning its
    complexity:
      - "always_estimate": just use the task's own estimated_time_min --
        this is what the app would show with NO model at all.
      - "task_type_average": predict the historical average actual_time_min
        for that task_type, ignoring weather/skill/machine entirely.
    Evaluated the same way as the model (5-fold CV) for a fair comparison --
    computing a task_type average using rows the fold can also see would be
    an unfair advantage.
    """
    y = df["actual_time_min"]
    kf = KFold(n_splits=5, shuffle=True, random_state=42)

    always_estimate_maes = []
    task_type_avg_maes = []

    for train_idx, test_idx in kf.split(df):
        train_df, test_df = df.iloc[train_idx], df.iloc[test_idx]

        # Baseline 1: always predict the task's own estimate.
        pred_estimate = test_df["estimated_time_min"]
        always_estimate_maes.append(mean_absolute_error(test_df["actual_time_min"], pred_estimate))

        # Baseline 2: predict this task_type's average actual_time_min,
        # computed ONLY from the training fold (no leakage).
        type_avg = train_df.groupby("task_type")["actual_time_min"].mean()
        pred_type_avg = test_df["task_type"].map(type_avg).fillna(train_df["actual_time_min"].mean())
        task_type_avg_maes.append(mean_absolute_error(test_df["actual_time_min"], pred_type_avg))

    return {
        "always_estimate_mae": float(np.mean(always_estimate_maes)),
        "task_type_average_mae": float(np.mean(task_type_avg_maes)),
    }


def residual_breakdown(df: pd.DataFrame) -> pd.DataFrame:
    """
    Out-of-fold residuals (each row predicted by a model that never trained
    on it, via the same 5-fold split) broken down by task_type and weather --
    reveals whether error is roughly even across categories or concentrated
    in a few (e.g. maybe Demolition, the longest/most-variable task, is
    where most of the error lives).
    """
    X, y = df[ALL_FEATURES], df["actual_time_min"]
    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    oof_pred = np.zeros(len(df))

    for train_idx, test_idx in kf.split(X):
        pipe = make_pipeline()
        pipe.fit(X.iloc[train_idx], y.iloc[train_idx])
        oof_pred[test_idx] = pipe.predict(X.iloc[test_idx])

    result = df.copy()
    result["predicted"] = oof_pred
    result["abs_error"] = (result["actual_time_min"] - result["predicted"]).abs()
    result["pct_error"] = result["abs_error"] / result["actual_time_min"] * 100

    by_type = result.groupby("task_type")["abs_error"].agg(["mean", "std", "count"]).sort_values("mean", ascending=False)
    by_weather = result.groupby("weather")["abs_error"].agg(["mean", "std", "count"]).sort_values("mean", ascending=False)
    by_skill = result.groupby("operator_skill")["abs_error"].agg(["mean", "std", "count"]).sort_values("mean", ascending=False)

    return by_type, by_weather, by_skill, result


def main():
    df = load_data()
    print(f"Loaded {len(df)} completed tasks with actual_time_min.\n")

    print("=" * 60)
    print("1. TRAIN-FIT METRICS (fit on all data, scored on same data)")
    print("=" * 60)
    train_m = train_fit_metrics(df)
    print(f"  MAE: {train_m['mae']:.2f} min")
    print(f"  R^2: {train_m['r2']:.3f}")

    print()
    print("=" * 60)
    print("2. 5-FOLD CROSS-VALIDATION (honest generalization estimate)")
    print("=" * 60)
    cv_m = cross_val_metrics(df)
    print(f"  MAE: {cv_m['mae_mean']:.2f} min (+/- {cv_m['mae_std']:.2f})")
    print(f"  R^2: {cv_m['r2_mean']:.3f} (+/- {cv_m['r2_std']:.3f})")

    print()
    print("=" * 60)
    print("3. OVERFITTING CHECK (train MAE vs CV MAE)")
    print("=" * 60)
    gap = cv_m["mae_mean"] - train_m["mae"]
    gap_pct = gap / train_m["mae"] * 100 if train_m["mae"] else 0
    print(f"  Train MAE: {train_m['mae']:.2f} min | CV MAE: {cv_m['mae_mean']:.2f} min")
    print(f"  Gap: {gap:.2f} min ({gap_pct:.0f}% worse on unseen data)")
    if gap_pct < 15:
        print("  -> Small gap: model is NOT meaningfully overfitting.")
    elif gap_pct < 40:
        print("  -> Moderate gap: some overfitting, likely acceptable at this data size.")
    else:
        print("  -> Large gap: real overfitting risk, model may be memorizing.")

    print()
    print("=" * 60)
    print("4. BASELINE COMPARISON (is the model actually earning its keep?)")
    print("=" * 60)
    base_m = baseline_metrics(df)
    print(f"  Always use estimated_time_min:      MAE = {base_m['always_estimate_mae']:.2f} min")
    print(f"  Task-type historical average:       MAE = {base_m['task_type_average_mae']:.2f} min")
    print(f"  GradientBoostingRegressor (5-fold):  MAE = {cv_m['mae_mean']:.2f} min")
    improvement_vs_estimate = (base_m["always_estimate_mae"] - cv_m["mae_mean"]) / base_m["always_estimate_mae"] * 100
    improvement_vs_type_avg = (base_m["task_type_average_mae"] - cv_m["mae_mean"]) / base_m["task_type_average_mae"] * 100
    print(f"  Model improves over raw estimate by:   {improvement_vs_estimate:.0f}%")
    print(f"  Model improves over task-type avg by:  {improvement_vs_type_avg:.0f}%")

    print()
    print("=" * 60)
    print("5. RESIDUAL BREAKDOWN (out-of-fold predictions)")
    print("=" * 60)
    by_type, by_weather, by_skill, result = residual_breakdown(df)
    print("\nBy task_type (mean absolute error, minutes):")
    print(by_type.to_string())
    print("\nBy weather:")
    print(by_weather.to_string())
    print("\nBy operator_skill:")
    print(by_skill.to_string())

    print()
    print(f"Overall mean % error: {result['pct_error'].mean():.1f}%")
    print(f"Overall median % error: {result['pct_error'].median():.1f}%")
    print(f"90th percentile absolute error: {result['abs_error'].quantile(0.9):.1f} min")
    print(f"Worst single prediction: {result['abs_error'].max():.1f} min off "
          f"(task_type={result.loc[result['abs_error'].idxmax(), 'task_type']}, "
          f"weather={result.loc[result['abs_error'].idxmax(), 'weather']})")


if __name__ == "__main__":
    main()
