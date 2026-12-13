(()=>{
const C=window.RFK||{},$=s=>document.querySelector(s),rm=matchMedia("(prefers-reduced-motion:reduce)").matches;
document.querySelectorAll("[data-bind]").forEach(e=>e.textContent=C[e.dataset.bind]||e.textContent);
document.title=C.name||document.title;$("#yr").textContent=new Date().getFullYear();
const note=(t,err)=>{const n=$("#note");n.textContent=t;n.classList.toggle("err",!!err)};
// decode animation: random glyphs resolve into the real text
const G="ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&";
function scramble(el,text,ms){if(rm){el.textContent=text;return}const t0=performance.now();(function f(t){const p=Math.min((t-t0)/ms,1);el.textContent=[...text].map((c,i)=>c===" "||c==="-"||i<p*text.length?c:G[Math.random()*G.length|0]).join("");if(p<1)requestAnimationFrame(f)})(t0)}
scramble($("#title"),C.name||$("#title").textContent,1100);
// button ripple
document.querySelectorAll(".btn").forEach(b=>b.addEventListener("pointerdown",e=>{const r=b.getBoundingClientRect(),d=Math.max(r.width,r.height)/2,s=document.createElement("i");s.className="rip";s.style.cssText=`width:${d}px;height:${d}px;left:${e.clientX-r.left-d/2}px;top:${e.clientY-r.top-d/2}px`;b.append(s);setTimeout(()=>s.remove(),650)}));
// 3D card tilt
const card=$("#card");
if(!rm&&matchMedia("(hover:hover)").matches){card.addEventListener("pointermove",e=>{const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;card.style.transform=`perspective(900px) rotateY(${x*8}deg) rotateX(${-y*8}deg)`});card.addEventListener("pointerleave",()=>card.style.transform="")}
// backend calls (see README.txt)
async function api(p){if(!C.apiBase)throw Error("Backend not connected.");const r=await fetch(C.apiBase.replace(/\/$/,"")+p),j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||"Server error "+r.status+". Try again in a moment.");return j}
async function watch(id){for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,2000));let s;try{s=await api("/status?id="+id)}catch{continue}if(s.state==="linked")note("Linked. Sending your session ID to WhatsApp.");if(s.state==="sent"){note("Done. Your session ID is in your WhatsApp chat with yourself. Copy it, keep it private, then deploy below.");return}if(["failed","expired","gone"].includes(s.state)){note(s.error||"Time ran out. Get a new code and try again.",1);return}}}
async function run(btn,fn){btn.disabled=true;note("Working");try{await fn()}catch(e){note(e.message,1)}finally{btn.disabled=false}}
$("#getCode").onclick=e=>run(e.currentTarget,async()=>{const n=$("#num").value.replace(/\D/g,"");if(n.length<8)throw Error("Enter your number with country code, digits only.");const d=await api("/pair?number="+n);if(!d.code)throw Error("No code received. Check the number and try again.");scramble($("#code"),d.code,1200);note("In WhatsApp, open Linked devices, tap Link with phone number, then enter this code.");watch(d.id)});
// ghost-thread background: drifting points that link up and shy away from the pointer
const cv=$("#bg"),x=cv.getContext("2d");let W,H,P=[],m={x:-999,y:-999};
const size=()=>{W=cv.width=innerWidth;H=cv.height=innerHeight;P=Array.from({length:Math.min(90,W*H/14000|0)},()=>({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.3,vy:(Math.random()-.5)*.3}))};
addEventListener("resize",size);addEventListener("pointermove",e=>{m.x=e.clientX;m.y=e.clientY});size();
(function draw(){x.clearRect(0,0,W,H);for(const p of P){p.x+=p.vx;p.y+=p.vy;if(p.x<0||p.x>W)p.vx*=-1;if(p.y<0||p.y>H)p.vy*=-1;const dx=p.x-m.x,dy=p.y-m.y,d=Math.hypot(dx,dy)||1;if(d<120){p.x+=dx/d*1.5;p.y+=dy/d*1.5}x.fillStyle="rgba(127,231,242,.7)";x.fillRect(p.x,p.y,2,2)}
for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){const d=Math.hypot(P[i].x-P[j].x,P[i].y-P[j].y);if(d<110){x.strokeStyle=`rgba(139,124,255,${.25*(1-d/110)})`;x.beginPath();x.moveTo(P[i].x,P[i].y);x.lineTo(P[j].x,P[j].y);x.stroke()}}
if(!rm)requestAnimationFrame(draw)})();
// deploy section
const repo=C.repo,path=repo.replace(/^https?:\/\//,""),dir=repo.split("/").pop();
$("#repoLink").href=repo;$("#repoLink b").textContent=path;
$("#heroku").href="https://heroku.com/deploy?template="+repo;
$("#render").href="https://render.com/deploy?repo="+repo;
$("#koyeb").href="https://app.koyeb.com/deploy?type=git&builder=dockerfile&branch=main&name=rfk-md&repository="+path;
const ENV=`SESSION_ID=RFKMD~paste-your-session-id\nSUDO={SUDO}\nWORK_TYPE=private\nBOT_NAME=${C.name}\nOWNER_NAME=${C.owner}`;
const setEnv=n=>$("#env").textContent=ENV.replace("{SUDO}",n||"your-number-with-country-code");setEnv("");
$("#num").addEventListener("input",e=>setEnv(e.target.value.replace(/\D/g,"")));
$("#docker").textContent=`git clone ${repo}\ncd ${dir}\ndocker build -t rfk-md .\ndocker run -d --restart unless-stopped -e SESSION_ID="RFKMD~paste-your-session-id" -e SUDO=91xxxxxxxxxx rfk-md`;
$("#local").textContent=`git clone ${repo}\ncd ${dir}\nnpm install\n# add SESSION_ID and SUDO to config.env\nnpm start`;
document.querySelectorAll("[data-copy]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText($("#"+b.dataset.copy).textContent);b.textContent="Copied"}catch{b.textContent="Hold to copy"}setTimeout(()=>b.textContent="Copy",1800)});
})();
