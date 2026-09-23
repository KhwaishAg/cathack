import {
  Target, Gauge, Radio, CircleAlert, RotateCcw, GitBranch, ShieldCheck,
  Layers3, Lightbulb, CloudOff, BrainCircuit, AlertTriangle, Users, Map, ClipboardList,
} from "lucide-react";

/**
 * Full screen registry: the 11 screens from the design reference, PLUS 4 new
 * screens (12-15) added to carry existing working features that had no
 * equivalent in the reference design (Alert Budget, Shadow Expert, Site
 * Hazard Map, Handover Card) -- per explicit instruction to keep every
 * feature already implemented, not just the 11 the reference shipped with.
 */
export const screens = [
  { id: "arrival", number: "01", label: "Operator arrival", icon: Target },
  { id: "cockpit", number: "02", label: "Operator cockpit", icon: Gauge },
  { id: "live", number: "03", label: "Live machine state", icon: Radio },
  { id: "changed", number: "04", label: "Something changed", icon: CircleAlert },
  { id: "replay", number: "05", label: "Decision replay", icon: RotateCcw },
  { id: "whatif", number: "06", label: "Counterfactual", icon: GitBranch },
  { id: "risk", number: "07", label: "Predictive risk", icon: ShieldCheck },
  { id: "dna", number: "08", label: "Operator skill DNA", icon: Layers3 },
  { id: "training", number: "09", label: "Micro-training", icon: Lightbulb },
  { id: "offline", number: "10", label: "Offline mode", icon: CloudOff },
  { id: "mentor", number: "11", label: "AI mentor", icon: BrainCircuit },
  { id: "alerts", number: "12", label: "Alert budget", icon: AlertTriangle },
  { id: "shadow", number: "13", label: "Shadow expert", icon: Users },
  { id: "hazardmap", number: "14", label: "Site hazard map", icon: Map },
  { id: "handover", number: "15", label: "Shift handover", icon: ClipboardList },
];
