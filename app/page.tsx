"use client";

import { playerCardFrontImage } from "@/lib/cards/cardAssets";
import Image from "next/image";
import guide from "./HomeGuide.module.css";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { hasSavedBattleSession } from "@/lib/battle-pixi/state/battleSessionStore";

import { TitleNewsPanel } from "@/components/TitleNewsPanel";
import LegalFooter from "@/components/trust/LegalFooter";
import Link from "next/link";
import SiteIcon from "@/components/site/SiteIcon";
import SoftDialog from "@/components/site/SoftDialog";
import BGMPlayer from "@/components/BGMPlayer";

export default function HomePage() {
  const router = useRouter();

  const [loginOpen, setLoginOpen] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [canResume, setCanResume] = useState(false);

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setLoggedIn(!!user);
    };

    checkUser();
    setCanResume(hasSavedBattleSession());
  }, []);

  const handleStart = async () => {
    if (loggedIn) {
      router.push("/menu");
      return;
    }

    setLoginOpen(true);
  };

  const handleResumeBattle = () => {
    localStorage.setItem("battle_resume_requested", "true");
    router.push("/battle");
  };

  return (
    <main className="site-landing">
      <header className="site-landing-header">
        <Link href="/" className="site-landing-brand" aria-label="Destiny Wars home"><Image src="/images/team-c-title.webp" alt="Destiny Wars" width={160} height={89} unoptimized /></Link>
        <div className="site-landing-tools"><Link href="/how-to-play" className="site-secondary" aria-label="How to play"><SiteIcon name="help" /><span>How to play</span></Link><BGMPlayer /></div>
      </header>
      <section className="site-landing-grid">
        <div className="site-landing-copy"><p className="site-eyebrow">A LITTLE LUCK. A NEW DESTINY.</p><h1>Your next card.<br />Your next <span>adventure.</span></h1><p className="site-landing-description">Collect extraordinary characters. Build your hand.<br />Make the decisive draw in Destiny Wars.</p><div className="site-landing-actions"><button type="button" className="site-primary" onClick={handleStart}>Play now<SiteIcon name="arrow" /></button>{canResume && <button type="button" className="site-secondary" onClick={handleResumeBattle}>Continue battle<SiteIcon name="history" /></button>}</div><div className="site-landing-tags">Free to play<span />Gacha card game<span />Instant battles</div></div>
        <div className={`site-landing-art ${guide.burst}`} aria-label="Discover the Destiny Wars card collection"><Image unoptimized width={400} height={600} className="site-landing-card" src={playerCardFrontImage("SR2")} alt="SR character card" /><Image unoptimized width={400} height={600} className="site-landing-card" src={playerCardFrontImage("SSR2")} alt="SSR character card" /><Image unoptimized width={400} height={600} className="site-landing-card" src={playerCardFrontImage("UR1")} alt="UR character card" /><div className="site-landing-art-caption"><SiteIcon name="cards" />A world of characters to discover</div></div>
      </section>
      <section className={guide.guide} aria-labelledby="home-guide-title">
        <h2 id="home-guide-title">How to play</h2>
        <ol className={guide.steps} role="list">
          <li>
            <div className={`${guide.art} ${guide.pack}`}>
              <Image src="/images/home-guide.pack.v1.webp" alt="" width={447} height={451} unoptimized />
            </div>
            <span>Open pack</span>
          </li>
          <li>
            <div className={`${guide.art} ${guide.cards}`}>
              <Image src="/images/home-guide.cards.v1.webp" alt="" width={497} height={429} unoptimized />
            </div>
            <span>Get 5 cards</span>
          </li>
          <li>
            <div className={`${guide.art} ${guide.battle}`}>
              <Image src="/images/home-guide.battle.v1.webp" alt="" width={720} height={420} unoptimized />
            </div>
            <span>Battle <small>Defeat the enemy</small></span>
          </li>
        </ol>
      </section>
      <div className="site-landing-bottom"><div className="site-development-note"><strong>In development</strong><p>This game is still growing. Some features are unfinished, and progress may be reset while we keep building.</p></div><TitleNewsPanel /></div>
      <LegalFooter compact />
      <SoftDialog open={loginOpen} onClose={() => setLoginOpen(false)} title="Welcome to Destiny Wars">
        <div className="site-dialog-symbol"><SiteIcon name="pack" /></div><p className="site-dialog-copy">Your next adventure is one draw away.<br />Log in to keep your collection, or try guest mode.</p>
        <button type="button" className="site-primary site-button-full" onClick={() => router.push("/login")}>Log in / Sign up<SiteIcon name="account" /></button>
        <button type="button" className="site-secondary site-button-full" style={{ marginTop: 12 }} onClick={() => { localStorage.setItem("guest_mode", "true"); window.location.href = "/menu"; }}>Play as guest<SiteIcon name="arrow" /></button>
      </SoftDialog>
    </main>
  );
}
