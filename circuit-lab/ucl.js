// talks to the licence server
const RAW='https://raw.githubusercontent.com/engrubaidsite/store/main/circuit-lab/server.json';
async function ask(q){let u;for(const f of ['server.json?t='+Date.now(),RAW]){try{u=(await(await fetch(f)).json()).url;}catch(e){}if(u)break;}if(!u)throw Error('Registration opens soon. Please try again later.');let r;try{r=await(await fetch(u,{method:'POST',body:JSON.stringify(q)})).json();}catch(e){throw Error('The server does not answer. Please try again.');}if(!r.ok)throw Error(r.error);return r;}
const $=s=>document.querySelector(s),inPK=()=>{try{return/Karachi/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);}catch(e){return false;}};
