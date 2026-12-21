import {fixedMediaUrl,SITE_MEDIA_ORIGIN} from './site-media.mjs';
// Canonical URLs only: no caller-supplied host, bucket, path or query string.
export const MEDIA_ORIGIN='https://vihbxfezjfzjlklwpdtl.supabase.co';
export const MEDIA_BUCKET='nvo-cms-public-media';
export const RELEASE_WIDTHS=[480,768,1200,1920];
export const validMediaId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export function releaseMediaPath(release,asset,width){
 if(!validMediaId(release)||!validMediaId(asset)||!RELEASE_WIDTHS.includes(width))throw new Error('Invalid release media path');
 return 'releases/'+release.toLowerCase()+'/'+asset.toLowerCase()+'/'+width+'.webp';
}
export function publicMediaUrl(release,asset,width=1920){
 return MEDIA_ORIGIN+'/storage/v1/object/public/'+MEDIA_BUCKET+'/'+releaseMediaPath(release,asset,width);
}
export function projectImageSrc(base,src){
 if(typeof src!=='string')return undefined;
 if(src.startsWith(MEDIA_ORIGIN+'/storage/v1/object/public/'+MEDIA_BUCKET+'/releases/')&&/^https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co\/storage\/v1\/object\/public\/nvo-cms-public-media\/releases\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(480|768|1200|1920)\.webp$/.test(src))return src;
 if(/^https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co\/storage\/v1\/object\/public\/nvo-demo-public-media\/sha256\/[a-f0-9]{64}\/[a-f0-9-]{36}\.webp$/.test(src))return src;
 if(src.startsWith(SITE_MEDIA_ORIGIN)&&/^https:\/\/vihbxfezjfzjlklwpdtl\.supabase\.co\/storage\/v1\/object\/public\/nvo-site-media\/sha256\/[a-f0-9]{64}\/[a-zA-Z0-9%._-]+\.webp$/.test(src))return src;
 if(src.startsWith('images/')||src.startsWith('/images/'))return fixedMediaUrl(base,src);
 if(src.startsWith('cms-media/')||src.startsWith('/cms-media/'))return base+'/'+src.replace(/^\//,'');
 return undefined;
}
