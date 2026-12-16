/** Single public identity. No per-comment AI label and no invented persona names. */
export const JURY_DISPLAY_NAME = "AIPOGER 評審團";
export const JURY_TEAM_BADGE = "team";
export const JURY_DAILY_LIMIT = 15;
export const JURY_COMMENT_MAX = 280;
export const JURY_TOKEN_TTL_SECONDS = 30 * 60 * 60;

/** Words that comment on sound, melody, arrangement, or production. Checked outside the quoted lyric line. */
export const MUSIC_QUALITY_WORDS = [
  "旋律",
  "編曲",
  "伴奏",
  "混音",
  "母帶",
  "音質",
  "音色",
  "唱功",
  "人聲",
  "和聲",
  "節奏",
  "鼓點",
  "貝斯",
  "和弦",
  "製作",
  "質感",
  "好聽",
  "耐聽",
  "卡點",
  "音準",
  "樂器",
  "編排",
  "聲音",
  "聲線",
  "混響",
  "低音",
  "高音",
  "旋律線",
  "arrangement",
  "melody",
  "mixing",
  "mastering",
  "vocal",
  "vocals",
  "beat",
  "production",
  "sound quality",
] as const;

/** First-person memories the model must not invent. */
export const PERSONAL_EXPERIENCE_PATTERNS = [
  "我記得",
  "我想起",
  "讓我想起",
  "我曾經",
  "我以前",
  "當我",
  "我的朋友",
  "我聽的時候",
  "我第一次",
  "親身",
  "我自己也",
  "我有過",
  "回憶起我",
] as const;
