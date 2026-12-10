export const PLAYER_CARD_BACK_IMAGE = "/images/cards/player/card-back.v3.webp";

export type CardAssetSet = {
  frontImage: string;
  backImage: string;
};

const PLAYER_CARD_ID = /^(?:R[1-4]|SR[1-4]|SSR[1-4]|UR[1-3])$/;

/** The current front of a player card ("R1", "SSR2" ...). */
export function playerCardFrontImage(cardId: string) {
  const filename = PLAYER_CARD_ID.test(cardId) ? "card.v3.webp" : "card.webp";
  return `/images/cards/player/${cardId}/${filename}`;
}

/**
 * A stored picture of a player card brought up to its current front. Pulls,
 * decks and saved hands keep the path they were made with, which may name a
 * front that has since been redrawn. Any other path is returned as it is.
 */
export function currentPlayerCardImage(image: string) {
  const id = image.match(/^\/images\/cards\/player\/([A-Z]+\d+)\/card(?:\.v[23])?\.(?:webp|png)(?:[?#].*)?$/)?.[1];
  if (!id || !PLAYER_CARD_ID.test(id)) return image;
  return playerCardFrontImage(id);
}

export function enemyCardFrontImage(enemyId: number) {
  return `/images/cards/enemy/enemy${enemyId}/card.v3.webp`;
}

export function currentCardFrontImage(image: string) {
  const id = image.match(/^\/images\/cards\/enemy\/enemy(1[0-3]|[1-9])\/card(?:\.v3)?\.(?:webp|png)(?:[?#].*)?$/)?.[1];
  return id ? enemyCardFrontImage(Number(id)) : currentPlayerCardImage(image);
}

export function getPlayerCardAssetSet(cardId: string): CardAssetSet {
  return {
    frontImage: playerCardFrontImage(cardId),
    backImage: PLAYER_CARD_BACK_IMAGE,
  };
}

export function resolvePlayerCardBack(backImage?: string) {
  if (!backImage || backImage === "/images/cards/player/card-back-latest.png" || backImage === "/images/cards/player/card-back.webp") {
    return PLAYER_CARD_BACK_IMAGE;
  }
  return backImage;
}
