// Every small video or song placed in /movies is bundled with the site
const found=import.meta.glob('../movies/*.{mp4,webm,mp3,m4a,wav,ogg,MP4,MP3}',{eager:true,query:'?url',import:'default'}) as Record<string,string>
export const repo:Record<string,string>=Object.fromEntries(Object.entries(found).map(([k,v])=>[k.split('/').pop()!,v]))
export const isAudio=(n:string)=>/\.(mp3|m4a|wav|ogg)$/i.test(n)
