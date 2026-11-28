/**
 * Fade-ins that do not wait for the page's JavaScript (Nov 2026).
 *
 * Sections wrapped in <Reveal> start hidden and fade in as they scroll into
 * view. That used to be switched on by Reveal.jsx itself, which runs only
 * once React has downloaded and started -- on a first visit or a slow
 * connection several seconds in, and until then every section scrolled to
 * was a blank space. Visitors read that as the page being slow to load.
 *
 * This runs in <head> (app/[lang]/layout.jsx) instead, before anything is
 * drawn: it watches the page as it arrives and gives each .reveal the same
 * observer straight away, so a section fades in the moment it is in view,
 * however far the scripts have got. Reveal.jsx sees `data-rv-on` and leaves
 * those alone; sections added later (moving between pages) it handles as
 * before.
 *
 * The hiding itself is keyed to `data-rv` on <html>, which only this script
 * sets: if it ever failed to run, the sections would simply show.
 */
export const REVEAL_SCRIPT = `(function(){try{
var d=document.documentElement;if(!('IntersectionObserver' in window))return;
if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
d.setAttribute('data-rv','');
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;var el=e.target,dl=el.getAttribute('data-delay');
if(dl)el.style.transitionDelay=dl+'ms';el.classList.add('is-in');io.unobserve(el);});},{rootMargin:'0px 0px -12% 0px',threshold:0.08});
function idx(el){var k=el.children;for(var j=0;j<k.length;j++)k[j].style.setProperty('--i',j);}
function scan(){var r=document.querySelectorAll('.reveal:not([data-rv-on])');for(var i=0;i<r.length;i++){var el=r[i];el.setAttribute('data-rv-on','');
if(el.hasAttribute('data-stagger'))idx(el);io.observe(el);}}
var mo=new MutationObserver(scan);mo.observe(d,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',function(){scan();mo.disconnect();
var s=document.querySelectorAll('.reveal[data-stagger][data-rv-on]');for(var i=0;i<s.length;i++)idx(s[i]);});
}catch(e){document.documentElement.removeAttribute('data-rv');}})();`;
