const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const ui = {
  overlay: document.getElementById("startOverlay"),
  title: document.getElementById("overlayTitle"),
  text: document.getElementById("overlayText"),
  icon: document.getElementById("overlayIcon"),
  start: document.getElementById("startBtn"),
  score: document.getElementById("scoreValue"),
  extra: document.getElementById("extraValue"),
  extraLabel: document.getElementById("extraLabel"),
  record: document.getElementById("recordValue"),
  status: document.getElementById("statusValue"),
  gameTitle: document.getElementById("gameTitle"),
  eyebrow: document.getElementById("gameEyebrow")
};

let activeGame = "survival";
let running = false;
let paused = false;
let sound = true;
let last = 0;
let keys = {};
let mouse = { x: W / 2, y: H / 2, down: false };
let score = 0;
const records = {
  survival: Number(localStorage.getItem("neon-survival-record") || 0),
  runner: Number(localStorage.getItem("neon-runner-record") || 0)
};

const survival = {
  player: null, bullets: [], enemies: [], particles: [], crystals: [],
  wave: 1, waveTimer: 0, spawnTimer: 0, shake: 0, upgrade: null
};

const runner = {
  player: null, platforms: [], coins: [], obstacles: [], particles: [],
  speed: 270, distance: 0, spawnTimer: 0, coinTimer: 0
};

function pad(n) { return Math.floor(n).toString().padStart(5, "0"); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function setOverlay(title, text, icon = "◆", button = "INICIAR") {
  ui.title.textContent = title;
  ui.text.textContent = text;
  ui.icon.textContent = icon;
  ui.start.textContent = button;
  ui.overlay.classList.remove("hidden");
}

function resetSurvival() {
  survival.player = { x: W / 2, y: H / 2, r: 18, hp: 100, maxHp: 100, speed: 230, fire: 0.16, fireTimer: 0, dash: 0, inv: 0, level: 1, xp: 0, nextXp: 80 };
  survival.bullets = []; survival.enemies = []; survival.particles = []; survival.crystals = [];
  survival.wave = 1; survival.waveTimer = 0; survival.spawnTimer = 0; survival.shake = 0;
  score = 0;
}

function resetRunner() {
  runner.player = { x: 150, y: 380, w: 34, h: 44, vy: 0, vx: 0, grounded: true, jumps: 0, dash: 0, inv: 0 };
  runner.platforms = [{ x: 0, y: 470, w: 1100, h: 70 }, { x: 250, y: 360, w: 180, h: 20 }, { x: 520, y: 300, w: 170, h: 20 }, { x: 800, y: 390, w: 220, h: 20 }];
  runner.coins = []; runner.obstacles = []; runner.particles = [];
  runner.speed = 270; runner.distance = 0; runner.spawnTimer = 0; runner.coinTimer = 0;
  score = 0;
}

function startGame() {
  running = true; paused = false;
  ui.overlay.classList.add("hidden");
  ui.status.textContent = "EM JOGO";
  document.getElementById("pauseBtn").textContent = "Ⅱ PAUSAR";
  activeGame === "survival" ? resetSurvival() : resetRunner();
  updateUI();
  last = performance.now();
}

function endGame() {
  running = false;
  if (score > records[activeGame]) {
    records[activeGame] = score;
    localStorage.setItem(activeGame === "survival" ? "neon-survival-record" : "neon-runner-record", score);
  }
  ui.status.textContent = "FIM DE JOGO";
  setOverlay("Fim de partida", `Pontuação: ${pad(score)}  •  Melhor: ${pad(records[activeGame])}`, "◆", "JOGAR NOVAMENTE");
  updateUI();
}

function updateUI() {
  ui.score.textContent = pad(score);
  ui.record.textContent = pad(records[activeGame]);
  if (activeGame === "survival") {
    ui.extraLabel.textContent = "ONDA";
    ui.extra.textContent = String(survival.wave || 1).padStart(2, "0");
  } else {
    ui.extraLabel.textContent = "DISTÂNCIA";
    ui.extra.textContent = Math.floor(runner.distance) + "m";
  }
}

function switchGame(game) {
  activeGame = game;
  running = false; paused = false;
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.game === game));
  if (game === "survival") {
    ui.gameTitle.textContent = "Sobrevivência Neon";
    ui.eyebrow.textContent = "MODO GALAXIA";
    setOverlay("Sobrevivência Neon", "Sobreviva às ondas, colete cristais e evolua suas armas.", "◆");
  } else {
    ui.gameTitle.textContent = "Sky Runner";
    ui.eyebrow.textContent = "CORRIDA INFINITA";
    setOverlay("Sky Runner", "Corra pelas plataformas, salte duas vezes e desvie dos drones.", "▲");
  }
  ui.status.textContent = "PRONTO";
  resetSurvival(); resetRunner(); updateUI();
  draw();
}

function beep(freq = 440, duration = .05) {
  if (!sound) return;
  try {
    const ac = beep.ac || (beep.ac = new AudioContext());
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.frequency.value = freq; osc.type = "square";
    gain.gain.setValueAtTime(.035, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, ac.currentTime + duration);
    osc.connect(gain).connect(ac.destination); osc.start(); osc.stop(ac.currentTime + duration);
  } catch (_) {}
}

function updateSurvival(dt) {
  const p = survival.player;
  if (!p) return;
  p.fireTimer -= dt; p.dash -= dt; p.inv -= dt;
  let dx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let dy = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const len = Math.hypot(dx, dy) || 1;
  p.x += dx / len * p.speed * dt;
  p.y += dy / len * p.speed * dt;
  p.x = Math.max(p.r, Math.min(W - p.r, p.x));
  p.y = Math.max(p.r, Math.min(H - p.r, p.y));

  if ((mouse.down || keys.Space) && p.fireTimer <= 0) {
    const a = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    survival.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, r: 4, life: 1.2 });
    p.fireTimer = p.fire;
  }
  if (keys.ShiftLeft && p.dash <= 0) {
    p.x += dx / len * 95; p.y += dy / len * 95; p.dash = 1.2; p.inv = .35;
  }

  survival.spawnTimer -= dt;
  if (survival.spawnTimer <= 0) {
    const side = Math.floor(Math.random() * 4), e = { r: rnd(12, 19), hp: 2 + survival.wave * .18, speed: rnd(48, 72) + survival.wave * 3, type: Math.random() };
    if (side === 0) { e.x = rnd(0,W); e.y = -30; }
    if (side === 1) { e.x = W + 30; e.y = rnd(0,H); }
    if (side === 2) { e.x = rnd(0,W); e.y = H + 30; }
    if (side === 3) { e.x = -30; e.y = rnd(0,H); }
    survival.enemies.push(e);
    survival.spawnTimer = Math.max(.16, 1.1 - survival.wave * .055);
  }
  survival.waveTimer += dt;
  if (survival.waveTimer > 18) { survival.waveTimer = 0; survival.wave++; beep(700, .12); }

  for (const b of survival.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
  for (const e of survival.enemies) {
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    e.x += Math.cos(a) * e.speed * dt; e.y += Math.sin(a) * e.speed * dt;
    if (p.inv <= 0 && dist(e, p) < e.r + p.r) {
      p.hp -= 12; p.inv = .8; survival.shake = 8;
      beep(90, .12);
      if (p.hp <= 0) endGame();
    }
  }
  for (const c of survival.crystals) {
    c.life -= dt;
    if (dist(c, p) < 55) { c.x += (p.x-c.x)*dt*5; c.y += (p.y-c.y)*dt*5; }
    if (dist(c, p) < p.r + 8) {
      c.life = 0; p.xp += c.value;
      score += c.value * 5;
      if (p.xp >= p.nextXp) {
        p.xp -= p.nextXp; p.nextXp = Math.floor(p.nextXp * 1.25); p.level++;
        p.maxHp += 8; p.hp = p.maxHp; p.fire = Math.max(.07, p.fire * .88);
        beep(880, .2);
      }
    }
  }
  for (const b of survival.bullets) {
    for (const e of survival.enemies) {
      if (b.life > 0 && dist(b,e) < b.r + e.r) {
        b.life = 0; e.hp--;
        for (let i=0;i<4;i++) survival.particles.push({ x:e.x,y:e.y,vx:rnd(-100,100),vy:rnd(-100,100),life:rnd(.2,.5),color:"#fb4bc4" });
        if (e.hp <= 0) {
          e.dead = true; score += 20;
          survival.crystals.push({ x:e.x,y:e.y,r:7,value:10,life:8 });
          for (let i=0;i<8;i++) survival.particles.push({ x:e.x,y:e.y,vx:rnd(-180,180),vy:rnd(-180,180),life:rnd(.3,.8),color:e.type>.75?"#ffe66d":"#56f4ff" });
        }
      }
    }
  }
  survival.bullets = survival.bullets.filter(b => b.life > 0);
  survival.enemies = survival.enemies.filter(e => !e.dead);
  survival.crystals = survival.crystals.filter(c => c.life > 0);
  for (const q of survival.particles) { q.x += q.vx*dt; q.y += q.vy*dt; q.life -= dt; }
  survival.particles = survival.particles.filter(q => q.life > 0);
  survival.shake *= .88;
  updateUI();
}

function updateRunner(dt) {
  const p = runner.player;
  if (!p) return;
  runner.speed += dt * 2;
  runner.distance += runner.speed * dt / 20;
  score = Math.floor(runner.distance * 10);
  p.vy += 1250 * dt;
  p.dash -= dt; p.inv -= dt;
  if ((keys.KeyW || keys.ArrowUp || keys.Space) && p.jumps < 2 && p.jumpLock !== true) {
    p.vy = -520; p.jumps++; p.jumpLock = true;
  }
  if (!(keys.KeyW || keys.ArrowUp || keys.Space)) p.jumpLock = false;
  p.y += p.vy * dt;
  p.grounded = false;
  for (const plat of runner.platforms) {
    if (p.x+p.w > plat.x && p.x < plat.x+plat.w && p.y+p.h >= plat.y && p.y+p.h-p.vy*dt <= plat.y+8 && p.vy >= 0) {
      p.y = plat.y-p.h; p.vy = 0; p.grounded = true; p.jumps = 0;
    }
  }
  if (keys.ShiftLeft && p.dash <= 0) { p.dash = .8; p.inv = .25; runner.speed += 120; }
  runner.platforms.forEach(pl => pl.x -= runner.speed * dt);
  runner.coins.forEach(c => c.x -= runner.speed * dt);
  runner.obstacles.forEach(o => o.x -= runner.speed * dt);
  runner.particles.forEach(q => { q.x += q.vx*dt; q.y += q.vy*dt; q.life -= dt; });
  runner.platforms = runner.platforms.filter(pl => pl.x + pl.w > -50);
  runner.coins = runner.coins.filter(c => c.x > -30);
  runner.obstacles = runner.obstacles.filter(o => o.x + o.w > -30);
  runner.particles = runner.particles.filter(q => q.life > 0);

  runner.spawnTimer -= dt;
  if (runner.spawnTimer <= 0) {
    const gap = rnd(280, 480), y = rnd(290, 430);
    runner.platforms.push({ x: W + 40, y, w: rnd(150,260), h: 20 });
    if (Math.random() > .4) runner.obstacles.push({ x: W + 80, y: y-30, w: 28, h: 30, pulse: 0 });
    runner.spawnTimer = gap / runner.speed;
  }
  runner.coinTimer -= dt;
  if (runner.coinTimer <= 0) {
    const y = rnd(180, 380);
    for (let i=0;i<5;i++) runner.coins.push({ x: W + i*34, y: y-Math.sin(i/4*Math.PI)*30, r: 8, spin: Math.random()*6 });
    runner.coinTimer = rnd(1.2,2.5);
  }
  for (const c of runner.coins) {
    c.spin += dt*5;
    if (p.x+p.w>c.x-c.r && p.x<c.x+c.r && p.y+p.h>c.y-c.r && p.y<c.y+c.r) {
      c.x = -100; score += 50;
      for(let i=0;i<6;i++) runner.particles.push({x:c.x+100,y:c.y,vx:rnd(-80,80),vy:rnd(-100,20),life:rnd(.3,.6),color:"#ffe66d"});
      beep(660,.05);
    }
  }
  runner.coins = runner.coins.filter(c => c.x > -30);
  for (const o of runner.obstacles) {
    o.pulse += dt*5;
    if (p.inv<=0 && p.x+p.w>o.x && p.x<o.x+o.w && p.y+p.h>o.y && p.y<o.y+o.h) endGame();
  }
  if (p.y > H + 80) endGame();
  updateUI();
}

function drawSurvival() {
  ctx.fillStyle = "#08051a"; ctx.fillRect(0,0,W,H);
  ctx.save();
  if (survival.shake) ctx.translate(rnd(-survival.shake,survival.shake),rnd(-survival.shake,survival.shake));
  ctx.strokeStyle = "rgba(86,244,255,.06)";
  ctx.lineWidth = 1;
  for (let x=0;x<W;x+=48) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,H); ctx.stroke(); }
  for (let y=0;y<H;y+=48) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(W,y); ctx.stroke(); }

  for (const c of survival.crystals) {
    ctx.save(); ctx.translate(c.x,c.y); ctx.rotate(performance.now()/500);
    ctx.fillStyle="#ffe66d"; ctx.shadowColor="#ffe66d"; ctx.shadowBlur=12;
    ctx.fillRect(-5,-5,10,10); ctx.restore();
  }
  for (const b of survival.bullets) {
    ctx.fillStyle="#56f4ff"; ctx.shadowColor="#56f4ff"; ctx.shadowBlur=12;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
  }
  for (const e of survival.enemies) {
    ctx.save(); ctx.translate(e.x,e.y);
    ctx.fillStyle=e.type>.75?"#a24cff":"#fb4bc4";
    ctx.shadowColor=ctx.fillStyle; ctx.shadowBlur=15;
    ctx.beginPath();
    for(let i=0;i<8;i++){ const a=i*Math.PI/4, r=i%2?e.r*.65:e.r; ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  for (const q of survival.particles) { ctx.globalAlpha=Math.max(0,q.life*2); ctx.fillStyle=q.color; ctx.fillRect(q.x,q.y,4,4); }
  ctx.globalAlpha=1;

  const p=survival.player;
  if(p) {
    ctx.save(); ctx.translate(p.x,p.y);
    ctx.rotate(Math.atan2(mouse.y-p.y,mouse.x-p.x));
    ctx.fillStyle=p.inv>0?"#fff":"#56f4ff"; ctx.shadowColor="#56f4ff"; ctx.shadowBlur=20;
    ctx.beginPath(); ctx.moveTo(22,0); ctx.lineTo(-14,-13); ctx.lineTo(-8,0); ctx.lineTo(-14,13); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle="rgba(9,5,27,.85)"; ctx.fillRect(p.x-28,p.y-p.r-18,56,6);
    ctx.fillStyle="#56f4ff"; ctx.fillRect(p.x-28,p.y-p.r-18,56*p.hp/p.maxHp,6);
  }
  ctx.restore();

  ctx.fillStyle="#f7f5ff"; ctx.font="bold 13px monospace";
  ctx.fillText(`ONDA ${survival.wave}`,24,34);
  ctx.fillText(`NÍVEL ${p?.level||1}`,W-100,34);
  if(p){ ctx.fillStyle="rgba(154,147,186,.25)"; ctx.fillRect(W/2-100,26,200,5); ctx.fillStyle="#ffe66d"; ctx.fillRect(W/2-100,26,200*Math.min(1,p.xp/p.nextXp),5); }
}

function drawRunner() {
  const sky=ctx.createLinearGradient(0,0,0,H); sky.addColorStop(0,"#12072c"); sky.addColorStop(.65,"#28104a"); sky.addColorStop(1,"#09051b");
  ctx.fillStyle=sky; ctx.fillRect(0,0,W,H);
  ctx.fillStyle="rgba(251,75,196,.08)";
  for(let i=0;i<7;i++){ ctx.beginPath(); ctx.arc((i*170-runner.distance*8)%W,80+(i%3)*90,100-i*8,0,Math.PI*2); ctx.fill(); }
  ctx.strokeStyle="rgba(86,244,255,.12)";
  for(let i=0;i<20;i++){ const x=(i*55-runner.distance*2)%W; ctx.beginPath();ctx.moveTo(x,220);ctx.lineTo(x+25,220);ctx.stroke(); }

  for(const pl of runner.platforms){
    ctx.fillStyle="#24154b"; ctx.fillRect(pl.x,pl.y,pl.w,pl.h);
    ctx.fillStyle="#56f4ff"; ctx.shadowColor="#56f4ff"; ctx.shadowBlur=8; ctx.fillRect(pl.x,pl.y,pl.w,3);
  }
  ctx.shadowBlur=0;
  for(const c of runner.coins){
    ctx.save();ctx.translate(c.x,c.y);ctx.scale(Math.abs(Math.cos(c.spin))*0.8+.2,1);
    ctx.fillStyle="#ffe66d";ctx.shadowColor="#ffe66d";ctx.shadowBlur=15;ctx.beginPath();ctx.arc(0,0,c.r,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  for(const o of runner.obstacles){
    ctx.fillStyle="#fb4bc4";ctx.shadowColor="#fb4bc4";ctx.shadowBlur=12;
    ctx.beginPath();ctx.moveTo(o.x,o.y+o.h);ctx.lineTo(o.x+o.w/2,o.y);ctx.lineTo(o.x+o.w,o.y+o.h);ctx.closePath();ctx.fill();
  }
  for(const q of runner.particles){ctx.globalAlpha=Math.max(0,q.life*2);ctx.fillStyle=q.color;ctx.fillRect(q.x,q.y,5,5);}
  ctx.globalAlpha=1;
  const p=runner.player;
  if(p){
    ctx.save();ctx.translate(p.x+p.w/2,p.y+p.h/2);
    ctx.fillStyle=p.inv>0?"#fff":"#56f4ff";ctx.shadowColor="#56f4ff";ctx.shadowBlur=16;
    ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);
    ctx.fillStyle="#09051b";ctx.fillRect(5,-10,7,7);
    ctx.restore();
  }
  ctx.fillStyle="#f7f5ff";ctx.font="bold 13px monospace";ctx.fillText(`${Math.floor(runner.distance)}m`,24,34);
  ctx.fillText(`VEL ${Math.floor(runner.speed)}`,W-110,34);
}

function draw() {
  ctx.clearRect(0,0,W,H);
  activeGame==="survival"?drawSurvival():drawRunner();
}

function loop(now) {
  const dt=Math.min(.033,(now-last)/1000||0); last=now;
  if(running&&!paused){activeGame==="survival"?updateSurvival(dt):updateRunner(dt);}
  draw();
  requestAnimationFrame(loop);
}

document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>switchGame(tab.dataset.game)));
ui.start.addEventListener("click",()=>{
  if(paused){
    paused=false;
    running=true;
    ui.overlay.classList.add("hidden");
    ui.status.textContent="EM JOGO";
    document.getElementById("pauseBtn").textContent="Ⅱ PAUSAR";
  }else{
    startGame();
  }
});
document.getElementById("pauseBtn").addEventListener("click",()=>{
  if(!running)return;
  paused=!paused;ui.status.textContent=paused?"PAUSADO":"EM JOGO";
  document.getElementById("pauseBtn").textContent=paused?"▶ CONTINUAR":"Ⅱ PAUSAR";
  if(paused)setOverlay("Jogo pausado","Respire fundo. O desafio espera por você.","Ⅱ","CONTINUAR");
  else ui.overlay.classList.add("hidden");
});
ui.overlay.addEventListener("click",(event)=>{
  if(!paused||event.target!==ui.start)return;
});
document.getElementById("soundBtn").addEventListener("click",(event)=>{
  sound=!sound;event.currentTarget.textContent=sound?"♪":"×";
});

window.addEventListener("keydown",(event)=>{
  keys[event.code]=true;
  if(event.code==="Escape"&&running)document.getElementById("pauseBtn").click();
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(event.code))event.preventDefault();
});
window.addEventListener("keyup",(event)=>{keys[event.code]=false;});
canvas.addEventListener("mousemove",(event)=>{
  const r=canvas.getBoundingClientRect();mouse.x=(event.clientX-r.left)*(W/r.width);mouse.y=(event.clientY-r.top)*(H/r.height);
});
canvas.addEventListener("mousedown",()=>mouse.down=true);
window.addEventListener("mouseup",()=>mouse.down=false);

document.querySelectorAll(".mobile-controls button").forEach(button=>{
  const code=button.dataset.key;
  const down=(event)=>{event.preventDefault();keys[code]=true;if(code==="Space")keys.Space=true;};
  const up=(event)=>{event.preventDefault();keys[code]=false;if(code==="Space")keys.Space=false;};
  button.addEventListener("pointerdown",down);button.addEventListener("pointerup",up);button.addEventListener("pointercancel",up);
});

resetSurvival();resetRunner();switchGame("survival");requestAnimationFrame(loop);
