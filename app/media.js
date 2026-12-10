// Vidéos intégrables : seules les plateformes connues (YouTube, Dailymotion, Vimeo) deviennent un lecteur ;
// toute autre vidéo reste un lien vers la page source. Partagé par le site et scripts/fetch-medias.mjs.
export function embedOf(u) {
  let x;
  try { x = new URL(u); } catch { return null; }
  if (x.protocol !== "https:" && x.protocol !== "http:") return null;
  const h = x.hostname.replace(/^www\.|^m\./, "");
  if (h === "youtube.com" || h === "youtube-nocookie.com" || h === "youtu.be") {
    const id = h === "youtu.be" ? x.pathname.slice(1) : x.searchParams.get("v") || (x.pathname.match(/\/(?:embed|shorts|v|live)\/([\w-]{6,})/) || [])[1];
    return id && /^[\w-]{6,}$/.test(id) ? { provider: "YouTube", embed: `https://www.youtube-nocookie.com/embed/${id}`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } : null;
  }
  if (h === "dailymotion.com" || h === "dai.ly" || h === "geo.dailymotion.com") {
    const id = h === "dai.ly" ? x.pathname.slice(1) : x.searchParams.get("video") || (x.pathname.match(/\/(?:embed\/)?video\/([a-z0-9]+)/i) || [])[1];
    return id && /^[a-z0-9]+$/i.test(id) ? { provider: "Dailymotion", embed: `https://geo.dailymotion.com/player.html?video=${id}`, thumb: `https://www.dailymotion.com/thumbnail/video/${id}` } : null;
  }
  if (h === "vimeo.com" || h === "player.vimeo.com") {
    const id = (x.pathname.match(/\/(?:video\/)?(\d{5,})/) || [])[1];
    return id ? { provider: "Vimeo", embed: `https://player.vimeo.com/video/${id}` } : null;
  }
  return null;
}

// Une vidéo venue de data/medias.json n'est acceptée que si son lecteur est bien l'un des trois connus.
export function safeVideo(v) {
  if (!v || typeof v !== "object" || typeof v.embed !== "string") return null;
  const again = embedOf(v.embed);
  return again ? { ...again, thumb: again.thumb || "" } : null;
}
