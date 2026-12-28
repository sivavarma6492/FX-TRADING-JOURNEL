setInterval(()=>{const f=window.journalBack;if(f&&!f.old){const g=()=>{if(!f())location.replace('/pair.html');return true};g.old=true;window.journalBack=g}},400)
