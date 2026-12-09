// A minimal .zip writer (files stored, not compressed), so conversation files can be bundled in the browser.
// The page asks the server for a few files at a time, so there is no limit on how many can be downloaded.

const ZIP_CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const zipCrc=b=>{let c=0xffffffff;for(let i=0;i<b.length;i++)c=ZIP_CRC[(c^b[i])&255]^(c>>>8);return(c^0xffffffff)>>>0};

// files: [{name, bytes}] -> Blob
function makeZip(files){
 const enc=new TextEncoder(),now=new Date();
 const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
 const day=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 const parts=[],central=[];let offset=0;
 for(const f of files){
  const name=enc.encode(f.name),crc=zipCrc(f.bytes),size=f.bytes.length;
  const head=new DataView(new ArrayBuffer(30));
  head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(6,0x0800,true); // 0x0800: names are UTF-8
  head.setUint16(10,time,true);head.setUint16(12,day,true);head.setUint32(14,crc,true);head.setUint32(18,size,true);head.setUint32(22,size,true);head.setUint16(26,name.length,true);
  parts.push(head.buffer,name,f.bytes);
  const c=new DataView(new ArrayBuffer(46));
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);
  c.setUint16(12,time,true);c.setUint16(14,day,true);c.setUint32(16,crc,true);c.setUint32(20,size,true);c.setUint32(24,size,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
  central.push(c.buffer,name);
  offset+=30+name.length+size;
 }
 const centralSize=central.reduce((n,p)=>n+(p.byteLength??p.length),0);
 const end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,centralSize,true);end.setUint32(16,offset,true);
 return new Blob([...parts,...central,end.buffer],{type:"application/zip"});
}
