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
 *
 * It also marks the endless animations -- the partner strip, the turning
 * badge -- `in-view` while they are on (or near) the screen; CSS pauses them
 * otherwise. Running out of sight they drew a new frame 60 times a second for
 * nothing, which on a phone is battery and in the speed tests (which film
 * every frame) held the page up for most of a second.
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
var pio=new IntersectionObserver(function(es){es.forEach(function(e){e.target.classList.toggle('in-view',e.isIntersecting);});},{rootMargin:'100px 0px'});
function plays(){var p=document.querySelectorAll('.marquee:not([data-pv]),.about-badge:not([data-pv])');for(var i=0;i<p.length;i++){p[i].setAttribute('data-pv','');pio.observe(p[i]);}}
var mo=new MutationObserver(function(){scan();plays();});mo.observe(d,{childList:true,subtree:true});
document.addEventListener('DOMContentLoaded',function(){scan();plays();mo.disconnect();
var s=document.querySelectorAll('.reveal[data-stagger][data-rv-on]');for(var i=0;i<s.length;i++)idx(s[i]);});
}catch(e){document.documentElement.removeAttribute('data-rv');}})();`;
