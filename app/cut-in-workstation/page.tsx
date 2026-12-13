import RosterCutInPreview from "./RosterCutInPreview";
import styles from "./workstation.module.css";

export default function CutInWorkstationPage() {
  return (
    <main className={styles.page} lang="ja">
      <header className={styles.header}>
        <h1>カットイン ワークステーション</h1>
      </header>
      <RosterCutInPreview />
    </main>
  );
}
