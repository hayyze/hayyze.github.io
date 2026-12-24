function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}

// Temporarily disable public analytics ingestion while rate limiting and abuse controls are reviewed.
export async function onRequestPost(){
 return json({error:'analytics_temporarily_disabled'},503);
}
