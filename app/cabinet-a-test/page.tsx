import { notFound } from "next/navigation";
import CabinetATest from "./CabinetATest";

// Dev-only test play: the live battle inside the Blender-rendered Cabinet A picture (owner 2026-11-28).
export default function CabinetATestPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <CabinetATest />;
}
