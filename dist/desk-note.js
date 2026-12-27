// Fixed desk-local paper. The pen strokes use coordinates from the reference photo.
window.addDeskNote = function(desk,{Plane,Mesh,Group,Paper,Basic,CanvasTexture,sRGB,Box,renderer}){
  if(!desk || desk.getObjectByName('Love_note'))return;
  const top=desk.getObjectByName('Desk_top');
  const height=top ? new Box().setFromObject(top).max.y-desk.getWorldPosition(desk.position.clone()).y : .760;
  const side=.098;
  const root=new Group();
  root.name='Love_note';
  root.position.set(.298,height,.151);
  root.rotation.y=.108;
  desk.add(root);
  function canvas(n){
    const c=document.createElement('canvas');
    c.width=c.height=n;
    return c.getContext('2d');
  }
  function map(ctx){
    const t=new CanvasTexture(ctx.canvas);
    t.colorSpace=sRGB;
    t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  // The paper grain is generated once. Never resample noise as the camera moves.
  let seed=127;
  function noise(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const ink=canvas(768);
  const paper=ink.createImageData(768,768);
  for(let y=0;y<768;y++)for(let x=0;x<768;x++){
    const i=4*(y*768+x),v=y/768;
    const g=10*(noise()+noise()-1)+1.2*Math.sin(.047*x+.068*y)-9*Math.exp(-v*15);
    paper.data[i]=250+g;paper.data[i+1]=203+g+6*v;paper.data[i+2]=9+g+6*v;paper.data[i+3]=255;
  }
  ink.putImageData(paper,0,0);
  ink.scale(768/800,768/690);
  ink.translate(-80,-270);
  ink.lineCap=ink.lineJoin='round';
  function stroke(d,w){
    const p=new Path2D(d);
    ink.strokeStyle='rgba(67,49,22,.24)';ink.lineWidth=w+1.6;ink.stroke(p);
    ink.strokeStyle='rgba(34,30,27,.88)';ink.lineWidth=w*1.12;ink.stroke(p);
    ink.save();ink.translate(.55,-.4);ink.strokeStyle='rgba(20,19,17,.66)';ink.lineWidth=w*.38;ink.stroke(p);ink.restore();
  }
  stroke('M226 473 C230 457 242 423 252 403 Q258 386 268 374 Q272 370 273 382 C276 409 284 435 289 463 L288 470 L286 469',3.9);
  stroke('M226 471 Q239 430 257 390 M273 382 Q279 422 288 454',1.45);
  stroke('M302 421 Q306 415 307 429 Q310 441 310 475 Q309 455 320 448 C327 444 328 474 345 467 Q354 464 355 445 C356 466 365 470 377 460 Q388 451 384 431 C382 411 366 419 361 431 Q356 440 356 448',3.5);
  stroke('M355 447 Q355 462 347 466 M383 429 Q390 448 378 459',1.4);
  stroke('M419 414 C405 412 398 460 411 463 C428 469 439 452 437 430 Q436 419 426 412 C418 405 415 366 427 361 Q433 357 459 355 L487 349',3.25);
  stroke('M405 450 Q402 422 418 413 M438 432 Q437 458 422 462',1.4);
  stroke('M453 463 C452 447 460 429 469 419 C474 446 470 465 485 463 Q495 463 505 449 M454 460 Q461 437 470 417',2.8);
  stroke('M510 416 L513 469 Q519 446 524 445 Q528 441 529 453 C532 474 554 470 561 455 L565 435 Q564 421 549 422 C534 422 526 450 523 470 M532 424 Q547 420 555 423',3.2);
  stroke('M205 493 L207 495 C266 490 370 481 414 485 Q476 489 539 495 L519 501',2.8);
  stroke('M226 493 Q367 481 413 485 L537 496',1.3);
  stroke('M300 571 Q298 565 316 565 Q349 562 363 571 Q341 565 311 566 M331 569 Q330 603 334 626 M329 588 L325 593 M329 580 Q329 614 333 622',2.65);
  stroke('M373 606 C389 613 408 575 388 576 L382 573 Q391 577 378 588 C370 596 365 637 388 633 C405 632 420 609 430 610',3.3);
  stroke('M375 601 Q374 590 390 576 M371 613 Q373 642 400 629',1.6);
  stroke('M450 594 C461 573 432 571 432 610 C432 632 473 625 475 607 C477 589 457 565 438 567 Q451 544 459 533 Q467 523 481 523',2.85);
  stroke('M433 601 Q424 625 450 624 M439 566 L452 544',1.4);
  stroke('M498 612 Q500 626 515 623 C532 619 550 581 536 580 Q516 578 522 598 C526 610 536 619 541 629 M520 596 Q517 579 535 579 M539 587 Q537 604 526 613',3.2);
  stroke('M658 647 C638 619 605 554 610 522 C612 492 653 516 648 576 Q638 595 641 597 L650 597 L640 596 Q634 579 677 547 C701 528 704 534 695 558 Q681 596 666 623 L660 642',2.8);
  stroke('M612 518 Q601 552 656 645 M638 584 Q655 561 686 541 M696 536 Q706 531 680 593',1.35);
  // Distances in metres. The top 15 mm stay bonded to the desk.
  // Roll the free corner about a diagonal axis, preserving arc length.
  const n=32,stride=n+1,count=stride*stride,thickness=.00013;
  const geo=new Plane(side,side,n,n);
  const {position,uv}=geo.attributes;
  const colors=[],rim=[];
  for(let i=0;i<count;i++){
    const u=uv.getX(i),v=1-uv.getY(i);
    const py=v/(1.13-.13*v);
    uv.setXY(i,(145-43*py+(671+85*py)*u-80)/800,1-(287-5*u+py*(657+5*u)-270)/690);
    const free=Math.max(0,(v-.155)/.845);
    const dist=Math.max(0,.0185-side*(.60*(1-u)+.80*(1-v)));
    const radius=.015,theta=dist/radius,shorten=dist-radius*Math.sin(theta);
    const bow=free**2*(.0028+.0012*u+.0021*(1-u)**5-.0012*Math.sin(Math.PI*u));
    const wave=.00046*free**2*Math.sin(10*u+1.6*v);
    const lift=radius*(1-Math.cos(theta));
    position.setXYZ(i,side*(u-.5)-.6*shorten,side*(.5-v)+.8*shorten+.00019*free**3,
      .00021+bow+wave+lift);
    // Diffuse falloff along the rolled edge and the narrow glue line.
    const light=1-.28*(1-Math.cos(theta))-.045*free**3-.037*Math.exp(-(((v-.15)/.06)**2));
    colors.push(light,light,light);
  }
  geo.computeVertexNormals();
  // Blank reverse and cut edge share the same texture atlas and draw call.
  const vertices=[...position.array],coords=[...uv.array],ids=[...geo.index.array];
  const normal=geo.attributes.normal,normals=[...normal.array];
  for(let i=0;i<count;i++){
    for(let j=0;j<3;j++){
      vertices.push(position.array[3*i+j]-thickness*normal.array[3*i+j]);
      normals.push(-normal.array[3*i+j]);
    }
    coords.push(.5,.15);colors.push(.55,.48,.33);
  }
  for(let i=0;i<geo.index.count;i+=3){
    const t=geo.index.array;
    ids.push(count+t[i],count+t[i+2],count+t[i+1]);
  }
  for(let i=0;i<n;i++)rim.push(i);
  for(let i=0;i<n;i++)rim.push(n+i*stride);
  for(let i=0;i<n;i++)rim.push(count-1-i);
  for(let i=0;i<n;i++)rim.push((n-i)*stride);
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length],k=vertices.length/3;
    const dx=position.getX(b)-position.getX(a),dy=position.getY(b)-position.getY(a);
    const len=Math.hypot(dx,dy);
    for(const j of [a,b,a+count,b+count]){
      vertices.push(vertices[3*j],vertices[3*j+1],vertices[3*j+2]);
      normals.push(-dy/len,dx/len,0);coords.push(.5,.15);colors.push(.94,.88,.68);
    }
    ids.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const Attribute=position.constructor;
  geo.setAttribute('position',new Attribute(new Float32Array(vertices),3));
  geo.setAttribute('normal',new Attribute(new Float32Array(normals),3));
  geo.setAttribute('uv',new Attribute(new Float32Array(coords),2));
  geo.setAttribute('color',new Attribute(new Float32Array(colors),3));
  geo.setIndex(ids);
  geo.computeBoundingSphere();
  const mat=new Paper({map:map(ink),ior:1.26,roughness:.89,metalness:0,vertexColors:true,polygonOffset:true,polygonOffsetUnits:-2});
  mat.name='Handwritten paper';
  const sheet=new Mesh(geo,mat);
  sheet.name='Love_note_paper';sheet.receiveShadow=false;sheet.rotation.x=-Math.PI/2;
  root.add(sheet);
  // Integrate an area light over the actual perimeter once. The gap below the
  // curled corner creates a wider penumbra than the glued edge.
  const sh=canvas(384),span=.146;
  sh.fillStyle='#fff';sh.globalAlpha=.013;
  for(let sample=0;sample<72;sample++){
    const angle=sample*2.39996323,r=Math.sqrt((sample+.5)/72);
    const sx=-.26+.94*r*Math.cos(angle),sy=.42+.94*r*Math.sin(angle);
    sh.beginPath();
    for(const i of rim){
      const h=position.getZ(i)+.00032;
      sh.lineTo(384*(.5+(position.getX(i)+sx*h)/span),384*(.5+(-position.getY(i)+sy*h)/span));
    }
    sh.closePath();sh.fill();
  }
  const shade=new Mesh(new Plane(span,span),new Basic({map:map(sh),color:0x301b09,opacity:.77,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:0,polygonOffsetUnits:-1}));
  shade.name='Love_note_contact';shade.rotation.x=-Math.PI/2;shade.position.y=.00007;
  shade.raycast=()=>{};root.add(shade);
};
