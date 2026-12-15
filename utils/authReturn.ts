/** Conserve une destination Ling après identification, sans redirection externe. */
export function authReturnPath(value: unknown): string {
 const text=Array.isArray(value)?value[0]:value;
 if(typeof text!=='string'||!text.startsWith('/')||text.startsWith('//'))return '/journee';
 try{const url=new URL(text,'https://ling.local');if(url.origin!=='https://ling.local'||['/login','/register'].includes(url.pathname))return '/journee';return url.pathname+url.search+url.hash;}catch{return '/journee';}
}
export function protectedReturnPath(pathname:string,params:Record<string,unknown>):string{
 const query=new URLSearchParams();for(const [key,value]of Object.entries(params))if(key!=='returnTo'&&typeof value==='string')query.set(key,value);
 return authReturnPath(pathname+(query.size?'?'+query.toString():''));
}
