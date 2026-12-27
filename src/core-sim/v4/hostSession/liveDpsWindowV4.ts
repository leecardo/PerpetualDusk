export function updateLiveDpsWindowV4(c: any, heroDmgSum: number, mercDmgSum: number): void {
  const tickDmgSum = heroDmgSum + mercDmgSum;
  if (tickDmgSum > 0) c.recentDmgWindow.push({ tick: c.tick, dmg: tickDmgSum, heroDmg: heroDmgSum, mercDmg: mercDmgSum });
  c.recentDmgWindow = c.recentDmgWindow.filter((x: any) => c.tick - x.tick <= 125);
  const winTotal = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.dmg || 0), 0);
  const winHero = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.heroDmg ?? x.dmg ?? 0), 0);
  const winMerc = c.recentDmgWindow.reduce((s: number, x: any) => s + (x.mercDmg || 0), 0);
  const elapsedSec = Math.max(0.5, Math.min(5, ((c.tick - (c.recentDmgWindow[0]?.tick ?? c.tick)) + 1) / 25));
  c.liveTotalDps = winTotal > 0 ? Math.round(winTotal / elapsedSec) : 0;
  c.liveHeroDps = winTotal > 0 ? Math.round(winHero / elapsedSec) : 0;
  c.liveMercDps = winTotal > 0 ? Math.round(winMerc / elapsedSec) : 0;
}
