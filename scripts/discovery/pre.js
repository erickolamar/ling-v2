(function(){try{localStorage.setItem('@ling_onboarding_v1:u1','done')}catch(e){}
var R=Date,d=new R();d.setHours(15,10,0,0);var off=d.getTime()-R.now();
function D(a,b,c,e,f,g,h){if(!(this instanceof D))return new R(R.now()+off).toString();
 var n=arguments.length;if(n===0)return new R(R.now()+off);if(n===1)return new R(a);if(n===2)return new R(a,b);if(n===3)return new R(a,b,c);if(n===4)return new R(a,b,c,e);if(n===5)return new R(a,b,c,e,f);if(n===6)return new R(a,b,c,e,f,g);return new R(a,b,c,e,f,g,h)}
D.prototype=R.prototype;D.now=function(){return R.now()+off};D.UTC=R.UTC;D.parse=R.parse;Object.setPrototypeOf(D,R);window.Date=D})();
