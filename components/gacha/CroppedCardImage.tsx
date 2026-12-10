import { CARD_DISPLAY_FACE_BACKGROUND, CARD_DISPLAY_FRAME, getCardDisplayCrop } from "@/components/gacha/pack-reveal/cardDisplayCrop";
import { currentCardFrontImage } from "@/lib/cards/cardAssets";

type Props = {
  src: string;
  alt: string;
  inspection?: boolean;
  onError?: () => void;
};

const UNCROPPED = { left: 0, top: 0, right: 0, bottom: 0 };

/** Shared display crop for final fronts and inspection. The asset URL is unchanged. */
export default function CroppedCardImage({ src, alt, inspection = false, onError }: Props) {
  const image = currentCardFrontImage(src);
  const crop = getCardDisplayCrop(image) ?? UNCROPPED;
  const width = 1 - crop.left - crop.right;
  const height = 1 - crop.top - crop.bottom;
  const frame = CARD_DISPLAY_FRAME;

  return (
    <span
      data-testid="cropped-card-image"
      className="pointer-events-none"
      style={{
        display: "block", position: "relative", overflow: "hidden", clipPath: frame.clipPath,
        backgroundColor: CARD_DISPLAY_FACE_BACKGROUND,
        width: inspection ? `min(100%, calc((100dvh - 200px) * ${frame.aspectRatio}))` : "100%",
        height: inspection ? "auto" : "100%",
        aspectRatio: frame.aspectRatio, margin: "0 auto",
      }}
    >
      <img
        src={image}
        alt={alt}
        draggable={false}
        onError={onError}
        style={{
          display: "block", position: "absolute", maxWidth: "none",
          // Consumer thumbnail themes must not independently scale/shadow the art.
          transform: "none", filter: "none",
          width: `${100 / width}%`, height: `${100 / height}%`,
          left: `${-100 * crop.left / width}%`, top: `${-100 * crop.top / height}%`,
        }}
      />
    </span>
  );
}
