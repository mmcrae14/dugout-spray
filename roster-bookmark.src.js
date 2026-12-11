(function(){
var t=document.querySelector('table');
if(!/maxpreps\.com$/.test(location.hostname)||!t){alert('Open a team’s Roster page on maxpreps.com, then tap this bookmark again.');return;}
var hs=[].map.call(t.querySelectorAll('th'),function(h){return h.innerText.trim().toLowerCase();});
function col(re,d){for(var i=0;i<hs.length;i++){if(re.test(hs[i]))return i;}return d;}
var cN=col(/^(\x23|no\.?|num)/,0),cP=col(/player|name|athlete/,1),cG=col(/grade|yr|class/,2),cX=col(/pos/,3);
function txt(c){return c?c.innerText.trim():'';}
var ps=[];
[].forEach.call(t.querySelectorAll('tr'),function(r){
var c=r.querySelectorAll('td');if(c.length<2)return;
var cell=c[cP],a=cell&&cell.querySelector('a');
var n=((a?a.innerText:txt(cell)).split('\n').map(function(x){return x.trim();}).filter(Boolean)[0])||'';
if(!n||/claimed profile/i.test(n))return;
var pos=txt(c[cX]),g=txt(c[cG]);
ps.push({num:txt(c[cN]).replace(/[^0-9]/g,''),name:n,grade:g==='-'?'':g,pos:pos==='-'?'':pos});
});
if(!ps.length){alert('No players found on this page. Open the team’s Roster tab on MaxPreps.');return;}
var m=document.title.match(/^(.*?)\s+(?:(?:Varsity|JV|Junior Varsity|Freshman)\s+)?(?:Baseball|Softball)/i);
var team=m?m[1].trim():'';
var s=JSON.stringify({ds:'roster',v:1,team:team,players:ps});
var o=document.getElementById('dsRosterBox');if(o)o.remove();
var d=document.createElement('div');d.id='dsRosterBox';
d.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:16px -apple-system,Helvetica,sans-serif';
var b=document.createElement('div');b.style.cssText='background:white;color:black;border-radius:16px;padding:20px;width:88vw;max-width:380px;text-align:center;box-sizing:border-box;display:flex;flex-direction:column';
var h=document.createElement('div');h.style.cssText='font-size:19px;font-weight:700;margin-bottom:6px';h.textContent=(team||'This team')+': '+ps.length+' players';
var p=document.createElement('div');p.style.cssText='color:dimgray;font-size:14px;margin-bottom:14px';p.textContent=ps.slice(0,4).map(function(x){return (x.num?x.num+' ':'')+x.name;}).join(', ')+(ps.length>4?', …':'');
var k=document.createElement('button');k.style.cssText='font-size:18px;font-weight:700;padding:14px;border-radius:12px;border:0;background:rgb(21,128,61);color:white;align-self:stretch';k.textContent='Copy roster';
var q=document.createElement('div');q.style.cssText='color:dimgray;font-size:13px;margin-top:10px';q.textContent='Then open Dugout Spray → Paste roster.';
var x=document.createElement('button');x.style.cssText='background:none;border:0;color:gray;font-size:15px;margin-top:10px;padding:8px';x.textContent='Close';
function done(){k.textContent='Copied ✓ Now open Dugout Spray';k.style.background='rgb(51,51,51)';}
function fb(){var ta=document.createElement('textarea');ta.value=s;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.appendChild(ta);ta.focus();ta.setSelectionRange(0,s.length);var ok=false;try{ok=document.execCommand('copy');}catch(e){}ta.remove();if(ok)done();else alert('Could not copy. Try again.');}
k.onclick=function(){if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(s).then(done,fb);}else fb();};
x.onclick=function(){d.remove();};
d.onclick=function(e){if(e.target===d)d.remove();};
d.dataset.roster=s;
b.appendChild(h);b.appendChild(p);b.appendChild(k);b.appendChild(q);b.appendChild(x);d.appendChild(b);document.body.appendChild(d);
})();
