const assert=require("node:assert/strict");
const {parseSpotify}=require(process.argv[2]);
const id="0123456789ABCDEFGHIJKL";
const valid=parseSpotify("https://open.spotify.com/intl-en/playlist/"+id+"?si=tracking#fragment");
assert.equal(valid.url,"https://open.spotify.com/playlist/"+id);
assert.equal(valid.embed,"https://open.spotify.com/embed/playlist/"+id);
assert.equal(parseSpotify("spotify:track:"+id).kind,"track");
for(const url of ["https://open.spotify.com.evil.com/track/"+id,"https://evil.com/track/"+id,"http://open.spotify.com/track/"+id,"https://a:b@open.spotify.com/track/"+id,"https://open.spotify.com/track/short","javascript:alert(1)","https://open.spotify.com/user/"+id,"https://open.spotify.com/track/"+id+"/extra"])assert.equal(parseSpotify(url),null,url);
console.log("PASS allowlisted Spotify URL, URI, canonical embed, tracking removal, credential and hostile URL rejection.");
