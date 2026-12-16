export default function JuryTeamBadge({ badge }: { badge?: string | null }) {
  if (badge !== "team") return null;
  return (
    <span style={{
      display: "inline-block",
      marginLeft: 6,
      padding: "0 6px",
      borderRadius: 999,
      border: "1px solid rgba(255,176,92,.55)",
      color: "#ffb05c",
      fontSize: 10,
      fontWeight: 800,
      letterSpacing: "0.08em",
      verticalAlign: "1px",
    }}>
      團隊
    </span>
  );
}
