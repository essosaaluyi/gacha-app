// After Effects 23+. Run from File > Scripts > Run Script File.
(function () {
  var root = File($.fileName).parent.parent.parent;
  var output = new Folder(root.fsName + "/outputs/after-effects/bucha-cutin-v1");
  var portrait = new File(output.fsName + "/assets/mami.png");
  if (!portrait.exists) {
    portrait = new File(root.fsName + "/public/images/battle-scenes/attack-faceoffs/character-layers/edited/player-UR1-faceoff-alpha-1920x1080.png");
  }
  if (!portrait.exists || (!output.exists && !output.create())) {
    throw new Error("The Mami art and the cut-in output folder are required.");
  }
  var projectFile = new File(output.fsName + "/bucha-style-cutin-v1.aep");
  var rebuild = 2;
  while (projectFile.exists) {
    projectFile = new File(output.fsName + "/bucha-style-cutin-v1-rebuild-" + rebuild + ".aep");
    rebuild += 1;
  }

  var width = 1920;
  var height = 1080;
  var fps = 30;
  var duration = 78 / fps;
  var project = app.newProject();
  if (!project) return;

  var parts = project.items.addFolder("Compositions");
  var footage = project.importFile(new ImportOptions(portrait));
  footage.name = "Mami | replaceable source art";
  var art = project.items.addFolder("Artwork");
  footage.parentFolder = art;

  function comp(name, w, h) {
    var item = project.items.addComp(name, w || width, h || height, 1, duration, fps);
    item.motionBlur = true;
    item.shutterAngle = 140;
    item.shutterPhase = -70;
    item.parentFolder = parts;
    return item;
  }

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property(name);
  }

  function set(layer, name, value) {
    transform(layer, "ADBE " + name).setValue(value);
  }

  function keys(property, stops) {
    for (var i = 0; i < stops.length; i += 1) {
      property.setValueAtTime(stops[i][0] / fps, stops[i][1]);
      var key = i + 1;
      property.setInterpolationTypeAtKey(key, KeyframeInterpolationType.LINEAR, KeyframeInterpolationType.LINEAR);
    }
  }

  function animate(layer, name, stops) {
    keys(transform(layer, "ADBE " + name), stops);
  }

  function shapeLayer(target, name) {
    var layer = target.layers.addShape();
    layer.name = name;
    set(layer, "Position", [0, 0]);
    return layer;
  }

  function contents(layer, name) {
    var vectors = layer.property("ADBE Root Vectors Group");
    var group = vectors.addProperty("ADBE Vector Group");
    group.name = name;
    group.moveTo(1);
    return vectors.property(1).property("ADBE Vectors Group");
  }

  function pathValue(points, closed) {
    var shape = new Shape();
    shape.vertices = points;
    shape.closed = closed;
    return shape;
  }

  function vectorPath(group, points, closed) {
    var path = group.addProperty("ADBE Vector Shape - Group");
    path.name = "Outline";
    var property = path.property("ADBE Vector Shape");
    property.setValue(pathValue(points, closed));
    return property;
  }

  function fill(group, color, opacity) {
    var paint = group.addProperty("ADBE Vector Graphic - Fill");
    paint.property("ADBE Vector Fill Color").setValue(color);
    paint.property("ADBE Vector Fill Opacity").setValue(opacity);
  }

  function stroke(group, color, thickness, opacity) {
    var paint = group.addProperty("ADBE Vector Graphic - Stroke");
    paint.property("ADBE Vector Stroke Color").setValue(color);
    paint.property("ADBE Vector Stroke Width").setValue(thickness);
    paint.property("ADBE Vector Stroke Opacity").setValue(opacity);
    paint.property("ADBE Vector Stroke Line Cap").setValue(2);
  }

  function polygon(layer, name, points, color, opacity) {
    var group = contents(layer, name);
    vectorPath(group, points, true);
    fill(group, color, opacity);
  }

  function ellipse(layer, name, center, size, color, opacity, thickness) {
    var group = contents(layer, name);
    var path = group.addProperty("ADBE Vector Shape - Ellipse");
    path.property("ADBE Vector Ellipse Size").setValue(size);
    path.property("ADBE Vector Ellipse Position").setValue(center);
    if (thickness) {
      stroke(group, color, thickness, opacity);
    } else {
      fill(group, color, opacity);
    }
  }

  function effect(layer, matchName, name) {
    var effect = layer.property("ADBE Effect Parade").addProperty(matchName);
    effect.name = name;
    return effect;
  }

  function blur(layer, amount) {
    effect(layer, "ADBE Gaussian Blur 2", "Light scatter").property(1).setValue(amount);
  }

  function beam(layer, name, x, y, length, slope, thickness, color, opacity) {
    var end = x + length;
    polygon(layer, name, [
      [x, y],
      [x + length * 0.16, y + length * 0.16 * slope - thickness / 2],
      [end, y + length * slope],
      [x + length * 0.22, y + length * 0.22 * slope + thickness / 2]
    ], color, opacity);
  }

  function marker(target, frame, name) {
    target.markerProperty.setValueAtTime(frame / fps, new MarkerValue(name));
  }

  var randomSeed = 301;
  function random(low, high) {
    randomSeed = (randomSeed * 16807) % 2147483647;
    return low + (high - low) * (randomSeed / 2147483647);
  }

  var ice = [0.74, 0.99, 1];
  var aqua = [0.14, 0.86, 1];
  var cyan = [0.035, 0.49, 1];
  var blue = [0.055, 0.18, 0.99];
  var coinGold = [1, 0.66, 0.14];
  var coinLight = [1, 0.94, 0.58];

  var plate = comp("02 - Blue speed lines and portrait");
  var background = plate.layers.addSolid([0.023, 0.045, 0.22], "Deep blue plate", width, height, 1, duration);
  var ramp = effect(background, "ADBE Ramp", "Indigo to cobalt");
  ramp.property(1).setValue([180, 920]);
  ramp.property(2).setValue([0.008, 0.023, 0.12]);
  ramp.property(3).setValue([1540, 145]);
  ramp.property(4).setValue([0.08, 0.13, 0.54]);
  ramp.property(6).setValue(40);

  var haze = shapeLayer(plate, "Cobalt and teal light");
  beam(haze, "Long cobalt bloom", -900, 1110, 3400, -0.35, 635, blue, 72);
  beam(haze, "Lower cyan bloom", -700, 1200, 3400, -0.24, 200, cyan, 58);
  beam(haze, "Soft violet streak", -900, 745, 3240, -0.31, 160, [0.24, 0.18, 0.89], 56);
  blur(haze, 145);
  haze.blendingMode = BlendingMode.SCREEN;
  animate(haze, "Opacity", [[0, 70], [10, 100], [22, 68], [45, 80], [58, 92], [69, 0]]);

  var streakColors = [blue, cyan, aqua, ice, [0.38, 0.35, 0.99]];
  function streakBank(name, count, speed, thickness, opacity, blurAmount) {
    var bank = shapeLayer(plate, name);
    for (var i = 0; i < count; i += 1) {
      var x = random(-2600, 2190);
      var slope = random(-0.34, -0.20);
      var y = random(-185, 1620) + x * slope;
      beam(bank, "Streak " + (i + 1), x, y, random(140, 1240), slope,
        random(0.22, 1) * thickness, streakColors[i % streakColors.length], random(opacity * 0.26, opacity));
    }
    bank.blendingMode = BlendingMode.SCREEN;
    bank.motionBlur = true;
    if (blurAmount) blur(bank, blurAmount);
    animate(bank, "Position", [[0, [0, 0]], [77, [speed, -speed * 0.27]]]);
    return bank;
  }

  streakBank("Wide streaks | distant", 51, 970, 62, 51, 14);
  streakBank("Fine blue and violet streaks", 115, 2220, 8, 78, 0);
  streakBank("White and cyan filaments", 66, 2540, 3.8, 93, 0);

  var actor = comp("03 - Mami source");
  var sourceLayer = actor.layers.add(footage);
  sourceLayer.name = "Replace this image";
  var eyeLight = shapeLayer(actor, "Eye catchlights | adjust to artwork");
  ellipse(eyeLight, "Near eye", [690, 421], [9, 7], ice, 87);
  ellipse(eyeLight, "Far eye", [808, 413], [7, 6], ice, 80);
  blur(eyeLight, 2);
  eyeLight.blendingMode = BlendingMode.ADD;
  animate(eyeLight, "Opacity", [[0, 0], [18, 0], [23, 73], [27, 18], [36, 0]]);
  var hero = plate.layers.add(actor);
  hero.name = "Mami | impact and drift";
  set(hero, "Anchor Point", [700, 420]);
  set(hero, "Rotate Z", -7);
  animate(hero, "Position", [[0, [1080, 435]], [6, [1060, 440]], [10, [914, 449]],
    [14, [842, 450]], [19, [862, 446]], [51, [832, 459]], [56, [811, 465]], [61, [694, 528]], [67, [618, 551]]]);
  animate(hero, "Scale", [[0, [157, 157]], [8, [151, 151]], [11, [144, 144]],
    [16, [136, 136]], [50, [140, 140]], [58, [145, 145]], [65, [152, 152]]]);
  hero.motionBlur = true;

  var rim = hero.duplicate();
  rim.name = "Mami | cyan edge bounce";
  rim.moveAfter(hero);
  var rimTint = effect(rim, "ADBE Tint", "Cyan bounce");
  rimTint.property(1).setValue([0.02, 0.08, 0.59]);
  rimTint.property(2).setValue(aqua);
  blur(rim, 30);
  rim.blendingMode = BlendingMode.ADD;
  animate(rim, "Opacity", [[0, 0], [8, 80], [18, 46], [42, 55], [52, 58], [63, 0]]);

  var wash = hero.duplicate();
  wash.name = "Mami | reflected rail light";
  wash.moveBefore(hero);
  var washTint = effect(wash, "ADBE Tint", "Cool highlight");
  washTint.property(1).setValue([0.008, 0.015, 0.05]);
  washTint.property(2).setValue(ice);
  washTint.property(3).setValue(64);
  var mask = wash.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
  mask.name = "Light crossing the lower silhouette";
  mask.property("ADBE Mask Shape").setValue(pathValue([[-300, 866], [1720, 365], [2100, 760], [-150, 1420]], true));
  mask.property("ADBE Mask Feather").setValue([142, 142]);
  wash.blendingMode = BlendingMode.SCREEN;
  animate(wash, "Opacity", [[0, 0], [8, 70], [13, 54], [21, 34], [47, 44], [55, 60], [63, 0]]);

  var coin = comp("04 - Gold coin artwork", 192, 192);
  var stamp = shapeLayer(coin, "Beveled coin and lightning stamp");
  ellipse(stamp, "Thrown shadow edge", [99, 103], [155, 155], [0.33, 0.12, 0.025], 100);
  ellipse(stamp, "Dark outer rim", [96, 96], [160, 160], [0.56, 0.23, 0.012], 100);
  ellipse(stamp, "Polished edge", [96, 94], [153, 153], coinLight, 100);
  ellipse(stamp, "Outer rim", [96, 95], [142, 142], [0.90, 0.48, 0.045], 100);
  ellipse(stamp, "Inner rim light", [96, 96], [126, 126], [0.45, 0.19, 0.018], 100, 6);
  ellipse(stamp, "Face", [96, 96], [118, 118], coinGold, 100);
  ellipse(stamp, "Inner face border", [96, 96], [103, 103], coinLight, 92, 2);
  var bolt = [[102, 47], [73, 99], [96, 99], [83, 144], [124, 86], [101, 86], [111, 47]];
  polygon(stamp, "Recessed strike", bolt, [0.42, 0.19, 0.025], 100);
  polygon(stamp, "Beveled strike", [[97, 47], [70, 96], [94, 96], [82, 136], [118, 84], [97, 84], [108, 47]], coinLight, 100);
  for (var notch = 0; notch < 24; notch += 1) {
    var a = notch * Math.PI / 12;
    ellipse(stamp, "Minted rim mark", [96 + Math.cos(a) * 69, 96 + Math.sin(a) * 69],
      [3.4, 3.4], notch < 12 ? [0.60, 0.27, 0.023] : coinLight, 85);
  }
  polygon(stamp, "Metal reflection", [[42, 78], [111, 22], [145, 37], [42, 103]], coinLight, 36);

  var main = comp("01 - CUT-IN | transparent master");
  main.parentFolder = project.rootFolder;
  main.bgColor = [0.009, 0.013, 0.029];
  var rig = main.layers.addNull();
  rig.name = "Impact motion";
  set(rig, "Anchor Point", [0, 0]);
  animate(rig, "Position", [[0, [0, 0]], [7, [0, 0]], [8, [-12, 8]], [9, [7, -5]], [10, [-4, 3]],
    [12, [2, -2]], [15, [0, 0]], [57, [0, 0]], [58, [5, -4]], [60, [-3, 2]], [63, [0, 0]]]);

  var field = main.layers.add(plate);
  field.name = "Blue plate and Mami";
  field.parent = rig;
  field.inPoint = 4 / fps;
  field.outPoint = 63 / fps;
  var matte = shapeLayer(main, "APERTURE | animated alpha matte");
  matte.parent = rig;
  var aperture = contents(matte, "Aperture");
  var left = -260;
  var right = 2180;
  function apertureShape(topLeft, topRight, bottomRight, bottomLeft) {
    return pathValue([[left, topLeft], [right, topRight], [right, bottomRight], [left, bottomLeft]], true);
  }
  var apertureStops = [
    [0, 831, 214, 214, 831],
    [4, 831, 214, 214, 831],
    [6, 809, 199, 228, 847],
    [8, 648, 43, 371, 951],
    [10, 444, -134, 568, 1083],
    [12, 395, -171, 657, 1132],
    [16, 422, -122, 637, 1105],
    [50, 446, -105, 613, 1101],
    [55, 461, -91, 600, 1096],
    [58, 566, 38, 471, 1005],
    [60, 754, 224, 341, 885],
    [63, 827, 274, 274, 827],
    [77, 827, 274, 274, 827]
  ];
  vectorPath(aperture, [[left, 831], [right, 214], [right, 214], [left, 831]], true);
  fill(aperture, [1, 1, 1], 100);
  var apertureKeys = [];
  for (var s = 0; s < apertureStops.length; s += 1) {
    var state = apertureStops[s];
    apertureKeys.push([state[0], apertureShape(state[1], state[2], state[3], state[4])]);
  }
  var outline = aperture.property("Outline").property("ADBE Vector Shape");
  keys(outline, apertureKeys);
  field.setTrackMatte(matte, TrackMatteType.ALPHA);

  var railOpacity = [[0, 0], [3, 0], [5, 17], [7, 100], [10, 100], [18, 81], [47, 77],
    [55, 90], [59, 100], [63, 59], [67, 11], [72, 0]];
  var readAperture = 'var p = thisComp.layer("APERTURE | animated alpha matte").content("Aperture").content("Outline").path.points();\n';
  function pathExpression(group, expression) {
    var path = group.property("Outline").property("ADBE Vector Shape");
    path.expression = readAperture + expression;
    path.valueAtTime(28 / fps, false);
    if (path.expressionError) throw new Error(path.expressionError);
  }

  function rail(layer, edge, thickness, color, opacity, twitch) {
    var group = contents(layer, edge + " edge");
    vectorPath(group, [[left, 831], [right, 214]], false);
    stroke(group, color, thickness, opacity);
    var indices = edge === "Upper" ? "[0,1]" : "[3,2]";
    pathExpression(group,
      'var ix = ' + indices + '; var a = p[ix[0]], b = p[ix[1]];\n' +
      'var line = [a];\n' +
      'for (var i = 1; i < 12; i++) {\n' +
      '  var q = i/12, dy = ' + twitch + ' * Math.sin(i*1.9 - time*22) * Math.sin(q*Math.PI);\n' +
      '  line.push([linear(q,0,1,a[0],b[0]), linear(q,0,1,a[1],b[1])+dy]);\n' +
      '}\nline.push(b); createPath(line, [], [], false);');
  }

  function rails(name, thickness, color, opacity, soft, twitch) {
    var layer = shapeLayer(main, name);
    layer.parent = rig;
    rail(layer, "Upper", thickness * 0.76, color, opacity * 0.84, twitch);
    rail(layer, "Lower", thickness, color, opacity, twitch);
    if (soft) blur(layer, soft);
    animate(layer, "Opacity", railOpacity);
    return layer;
  }

  rails("Rails | wide blue bloom", 68, cyan, 77, 66, 0);
  rails("Rails | cyan halo", 25, aqua, 91, 22, 0);
  rails("Rails | rippling light", 13, aqua, 84, 5, 6);
  rails("Rails | ice-white cores", 4.0, ice, 100, 0, 0);

  var chasers = shapeLayer(main, "Rails | travelling flares and light trails");
  chasers.parent = rig;
  for (var chase = 0; chase < 18; chase += 1) {
    var lower = chase % 3 !== 0;
    var sprite = contents(chasers, (lower ? "Lower" : "Upper") + " trail " + (chase + 1));
    var length = random(0.025, 0.19);
    var lightWidth = random(2.5, 12);
    vectorPath(sprite, [[0, 0], [1, 0], [0, 1]], true);
    fill(sprite, chase % 4 === 0 ? ice : aqua, random(48, 91));
    pathExpression(sprite,
      'var head = (time*' + random(0.4, 1.4).toFixed(3) + '+' + random(0, 1.6).toFixed(3) + ')%1.6-0.23;\n' +
      'var tail = head-' + length.toFixed(3) + ';\n' +
      'var a = p[' + (lower ? '3' : '0') + '], b = p[' + (lower ? '2' : '1') + '];\n' +
      'function edge(q,dy) { return [a[0]+q*(b[0]-a[0]), a[1]+q*(b[1]-a[1])+dy]; }\n' +
      'var y = ' + random(-24, 24).toFixed(3) + ' + Math.sin(head*31+time*10)*6;\n' +
      'createPath([edge(tail,y), edge(head,y), edge(head-(head-tail)*0.23,y+' + lightWidth.toFixed(3) + ')],[],[],true);');
  }
  blur(chasers, 3);
  animate(chasers, "Opacity", [[0, 0], [7, 0], [12, 100], [52, 92], [63, 15], [69, 0]]);

  var coins = comp("05 - Coins and glints");
  for (var i = 0; i < 22; i += 1) {
    var coinLayer = coins.layers.add(coin);
    coinLayer.name = "Coin " + (i + 1);
    coinLayer.motionBlur = true;
    var enter = Math.floor(random(7, 23));
    var leave = Math.floor(random(44, 68));
    var onLowerEdge = i % 3 !== 0;
    var startX = random(-980, 1560);
    var endX = startX + random(630, 1740);
    var slope = onLowerEdge ? -0.22 : -0.295;
    var edgeY = (onLowerEdge ? 1010 : 355) + random(-95, 83);
    var size = i < 4 ? random(38, 56) : random(11, 37);
    var phase = random(0, 6.28);
    var turn = random(3, 9);
    animate(coinLayer, "Position", [[enter, [startX, edgeY + startX * slope]],
      [leave, [endX, edgeY + endX * slope - random(12, 68)]]]);
    animate(coinLayer, "Rotate Z", [[enter, random(-92, 92)], [leave, random(75, 265)]]);
    animate(coinLayer, "Opacity", [[enter, 0], [enter + 4, 100], [leave - 6, 100], [leave, 0]]);
    transform(coinLayer, "ADBE Scale").expression =
      'var turn = Math.abs(Math.cos(time*' + turn.toFixed(3) + '+' + phase.toFixed(3) + '));\n' +
      '[' + size.toFixed(3) + ' * (0.10+0.90*turn), ' + size.toFixed(3) + '];';
    coinLayer.inPoint = enter / fps;
    coinLayer.outPoint = (leave + 1) / fps;
  }
  var scatter = main.layers.add(coins);
  scatter.name = "Spinning coins | front";
  scatter.parent = rig;

  var sparks = comp("06 - Sparks and afterimage");
  for (var particle = 0; particle < 47; particle += 1) {
    var spark = shapeLayer(sparks, "Spark " + (particle + 1));
    var tail = particle >= 25;
    var hit = Math.floor(tail ? random(59, 66) : random(4, 15));
    var end = Math.min(77, hit + Math.floor(random(7, 19)));
    var x = random(-80, 1970);
    var y = 770 - x * 0.24 + random(-14, 14);
    var energy = random(0.5, 1.6);
    var sparkColor = particle % 8 === 0 ? coinLight : ice;
    beam(spark, "Directional spark", -random(7, 26) * energy, 2, 34 * energy, -0.24,
      random(1.2, 4.8) * energy, sparkColor, 94);
    ellipse(spark, "Soft light", [0, 0], [9 * energy, 8 * energy], cyan, 65);
    animate(spark, "Position", [[hit, [x, y]], [end, [x + random(70, 300), y + random(-132, 22)]]]);
    animate(spark, "Opacity", [[hit, 0], [hit + 1, random(49, 100)], [end, 0]]);
    spark.inPoint = hit / fps;
    spark.outPoint = (end + 1) / fps;
    spark.motionBlur = true;
  }
  main.layers.add(sparks).name = "Opening and trailing sparks";

  var flare = comp("07 - Impact flare");
  var flareGlow = shapeLayer(flare, "Diffused blue lens glow");
  ellipse(flareGlow, "Electric blue", [960, 540], [650, 156], cyan, 89);
  ellipse(flareGlow, "Inner cyan", [960, 540], [412, 91], aqua, 83);
  blur(flareGlow, 84);
  var flareStreak = shapeLayer(flare, "Anamorphic light");
  beam(flareStreak, "Blue streak", -100, 815, 2150, -0.258, 98, blue, 91);
  beam(flareStreak, "Cyan streak", 136, 753, 1690, -0.258, 51, aqua, 97);
  beam(flareStreak, "White streak", 276, 716, 1370, -0.258, 20, ice, 96);
  blur(flareStreak, 12);
  var flareCore = shapeLayer(flare, "White point and cross star");
  polygon(flareCore, "Horizontal star", [[600, 631], [927, 528], [1300, 452], [996, 547]], ice, 99);
  polygon(flareCore, "Vertical star", [[933, 413], [973, 522], [987, 665], [950, 559]], ice, 90);
  ellipse(flareCore, "White nucleus", [960, 540], [67, 35], [1, 1, 1], 99);
  blur(flareCore, 6);

  var impact = main.layers.add(flare);
  impact.name = "Impact | blue-white diagonal sweep";
  impact.blendingMode = BlendingMode.ADD;
  animate(impact, "Position", [[0, [-420, 870]], [3, [-200, 803]], [5, [525, 666]],
    [7, [1055, 528]], [8, [1240, 474]], [10, [1720, 350]], [14, [2250, 205]]]);
  animate(impact, "Scale", [[2, [58, 44]], [7, [120, 187]], [8, [143, 278]], [12, [91, 99]]]);
  animate(impact, "Opacity", [[0, 0], [2, 0], [4, 75], [7, 100], [8, 100], [10, 49], [14, 0]]);
  impact.motionBlur = true;
  impact.outPoint = 15 / fps;

  var exit = main.layers.add(flare);
  exit.name = "Exit | collapsed seam afterimage";
  animate(exit, "Position", [[55, [1370, 392]], [61, [1015, 524]], [65, [913, 552]], [73, [1500, 409]]]);
  animate(exit, "Scale", [[55, [124, 20]], [61, [116, 39]], [64, [92, 17]], [73, [49, 7]]]);
  animate(exit, "Opacity", [[55, 0], [59, 23], [62, 75], [65, 41], [71, 0]]);
  exit.inPoint = 55 / fps;
  exit.outPoint = 72 / fps;

  marker(main, 4, "Impact travels up the diagonal");
  marker(main, 8, "Aperture opens");
  marker(main, 16, "Portrait and spinning coins");
  marker(main, 56, "Aperture collapses");
  marker(main, 73, "Transparent tail");

  var preview = comp("00 - PREVIEW | on charcoal");
  preview.parentFolder = project.rootFolder;
  preview.layers.addSolid([0.009, 0.013, 0.027], "Preview background", width, height, 1, duration);
  preview.layers.add(main);
  preview.time = 28 / fps;
  main.time = preview.time;
  preview.openInViewer();
  project.save(projectFile);
}());
