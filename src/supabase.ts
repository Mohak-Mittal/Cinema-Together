import {createClient} from '@supabase/supabase-js'
export const URL_=import.meta.env.VITE_SUPABASE_URL as string|undefined
export const KEY=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined
export const configured=!!(URL_&&KEY)
export const db=createClient(URL_||'http://localhost',KEY||'missing')
export type Media={id:string;name:string;path:string;size:number;kind:string;owner:string}
export type Room={id:string;name:string;code:string;host:string;media_id:string|null;repo_file?:string|null;playing:boolean;position:number;rate:number;updated_at:string}
