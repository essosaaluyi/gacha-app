import CabinetATest from "@/app/cabinet-a-test/CabinetATest";

// Owner 2026-12-12: the main battle runs in Cabinet A (v31), the cabinet built on /cabinet-a-test.
// CabinetATest wraps BattleScreen in its own Suspense and adds the still, the 3D DRAW handle and the 3D cards.
export default function BattlePage() {
  return <CabinetATest />;
}
