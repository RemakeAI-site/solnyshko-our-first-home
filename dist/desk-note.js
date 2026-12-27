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
  const geo=new Plane(side,side,28,28);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=1-uv.getY(i);
    // Inverse perspective of the photographed trapezoid. UVs stay on the sheet.
    const py=v/(1.13-.13*v);
    uv.setXY(i,(145-43*py+(671+85*py)*u-80)/800,1-(287-5*u+py*(657+5*u)-270)/690);
    const curl=.00012+.00115*v**3+.00095*v**5*u**6+.00019*v*v*Math.cos(u*6);
    position.setZ(i,curl);
    if(u===1&&v===1)position.setX(i,side/2-.00075);
  }
  geo.computeVertexNormals();
  const mat=new Paper({map:map(ink),ior:1.26,roughness:.93,metalness:0,side:2,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  mat.name='Handwritten paper';
  const sheet=new Mesh(geo,mat);
  sheet.name='Love_note_paper';sheet.receiveShadow=false;sheet.rotation.x=-Math.PI/2;
  root.add(sheet);
  // A soft contact shadow widens toward the unglued edge.
  const sh=canvas(256);
  const mask=sh.createImageData(256,256);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const v=Math.max(0,(y-23)/210),blur=.95+3.1*v**3;
    const dx=Math.max(0,23-x,x-233),dy=Math.max(0,23-y,y-233-v);
    const i=4*(y*256+x);
    mask.data[i]=mask.data[i+1]=mask.data[i+2]=255;
    mask.data[i+3]=Math.round(165*Math.exp(-(dx*dx+dy*dy)/(2*blur*blur)));
  }
  sh.putImageData(mask,0,0);
  const shade=new Mesh(new Plane(.12,.12),new Basic({map:map(sh),color:0x261506,opacity:.48,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  shade.name='Love_note_contact';shade.rotation.x=-Math.PI/2;shade.position.y=.000035;
  shade.raycast=()=>{};root.add(shade);
};
