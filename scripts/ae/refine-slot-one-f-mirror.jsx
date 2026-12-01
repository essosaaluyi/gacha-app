// Run in a copy of the tilt v2 AEP named slot-digit-1-f-tilt.v3.aep, with a render folder beside it.
(function () {
  var project = app.project;
  if (!project || !project.file || project.file.name !== "slot-digit-1-f-tilt.v3.aep") {
    throw new Error("Open the dedicated mirror-gold review copy first.");
  }

  function comp(name) {
    for (var i = 1; i <= project.numItems; i += 1) {
      var item = project.item(i);
      if (item instanceof CompItem && item.name === name) return item;
    }
    throw new Error("Missing composition: " + name);
  }

  var shot = comp("F Tilt - Transparent");
  var front = comp("F Tilt - Finished Front");
  var paint = comp("F Gold - Finish with Angle Response");
  var side = comp("F Gold - Side Reflection Plate");
  var preview = comp("F Tilt - Preview");
  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create the render folder beside the project.");
  if (paint.layer("Mirror - deep reflected room")) throw new Error("Use a fresh copy of tilt v2.");

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function effect(layer, matchName, name) {
    var entry = layer.property("ADBE Effect Parade").addProperty(matchName);
    entry.name = name;
    return entry;
  }

  function control(layer, name, value) {
    layer.property("ADBE Effect Parade").property(name).property(1).setValue(value);
  }

  function check(property, source) {
    property.expression = source;
    property.valueAtTime(13 / shot.frameRate, false);
    if (property.expressionError) throw new Error(property.expressionError);
  }

  var controls = shot.layer("GOLD MATERIAL CONTROLS");
  control(controls, "Gloss variation", 30);
  control(controls, "Side reflection strength", 89);
  effect(controls, "ADBE Slider Control", "Edge glints").property(1).setValue(76);
  var master = 'comp("' + shot.name + '")';
  var rig = master + '.layer("TILT - X, Y, Z rotation").transform';
  function setting(name) {
    return master + '.layer("' + controls.name + '").effect("' + name + '")(1).value';
  }
  var tilt = 'var response = clamp(' + setting("Angle response") + ', 0, 160) / 100;\n' +
    'var yaw = (' + rig + '.yRotation.valueAtTime(time) - 10) * response;\n' +
    'var pitch = (' + rig + '.xRotation.valueAtTime(time) + 8) * response;\n';

  function reflection(target, name, points, color, strength, blur, mode, center, travel) {
    var layer = target.layers.addShape();
    layer.name = name;
    var vectors = layer.property("ADBE Root Vectors Group");
    var path = vectors.addProperty("ADBE Vector Shape - Group");
    var shape = new Shape();
    shape.vertices = points;
    shape.closed = true;
    path.property("ADBE Vector Shape").setValue(shape);
    var fill = vectors.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue(color.concat(1));
    layer.blendingMode = mode;
    transform(layer, "Opacity").setValue(strength);
    effect(layer, "ADBE Gaussian Blur 2", "Reflection edge").property(1).setValue(blur);
    var position = transform(layer, "Position");
    position.setValue(center);
    check(position, tilt + '[value[0] + yaw * (' + travel[0] + '), value[1] + pitch * (' + travel[1] + ')];');
    return layer;
  }

  var previous = ["Dark reflected horizon", "Warm lower reflection", "Upper softbox", "Long warm box",
    "Broken narrow reflection", "Warm bounce at the foot", "Champagne specular - angle linked"];
  for (var i = 0; i < previous.length; i += 1) paint.layer(previous[i]).enabled = false;
  var palette = paint.layer("COLOR AND SWEEP CONTROLS");
  control(palette, "Face top", [1, 0.77, 0.13, 1]);
  control(palette, "Face base", [0.73, 0.31, 0.025, 1]);

  var screen = BlendingMode.SCREEN;
  var normal = BlendingMode.NORMAL;
  var gloss = paint.layer("Gloss variation - reflection only");
  reflection(paint, "Mirror - deep reflected room", [[-75, 244], [107, 268], [211, 252], [399, 205],
    [540, 195], [703, 212], [703, 310], [520, 297], [378, 340], [239, 387], [109, 405], [-75, 374]],
    [0.27, 0.115, 0.027], 75, 20, BlendingMode.MULTIPLY, [0, 0], [-0.67, 0.55]);
  var gold = reflection(paint, "Mirror - broad golden return", [[-45, 423], [107, 427], [238, 394],
    [344, 351], [467, 302], [603, 279], [689, 293], [698, 429], [557, 458], [429, 495],
    [254, 550], [107, 562], [-45, 548]], [1, 0.67, 0.055], 91, 11, screen, [0, 0], [-0.96, 0.65]);
  gold.setTrackMatte(gloss, TrackMatteType.LUMA);

  var softbox = reflection(paint, "Mirror - upper panel", [[-38, 245], [113, 212], [221, 167], [323, 111],
    [421, 78], [517, 75], [520, 112], [413, 129], [329, 165], [253, 213], [121, 264], [-38, 287]],
    [1, 0.91, 0.42], 96, 6, screen, [0, 0], [-1.04, -0.63]);
  softbox.setTrackMatte(gloss, TrackMatteType.LUMA);
  reflection(paint, "Mirror - upper white reflection", [[16, 241], [134, 214], [224, 171], [320, 118],
    [427, 86], [484, 84], [488, 112], [417, 121], [332, 150], [239, 207], [142, 246], [19, 272]],
    [1, 0.992, 0.89], 96, 3, normal, [0, 0], [-1.04, -0.63]);

  var diagonal = [
    [[141, -338], [225, -338], [157, -160], [75, 16], [19, 147], [-58, 335],
      [-150, 335], [-72, 177], [-9, 37], [55, -103], [100, -226]],
    [[160, -340], [200, -340], [124, -147], [60, 0], [8, 120], [-79, 330],
      [-121, 330], [-52, 184], [16, 29], [79, -122], [126, -242]],
    [[214, -344], [232, -344], [145, -127], [74, 37], [12, 184],
      [-49, 332], [-64, 332], [0, 163], [61, 20], [132, -148]]
  ];
  var halo = reflection(paint, "Mirror - warm edge of travelling reflection", diagonal[0],
    [1, 0.78, 0.15], 90, 10, screen, [318, 327], [-4.13, 1.02]);
  halo.setTrackMatte(gloss, TrackMatteType.LUMA);
  reflection(paint, "Mirror - bright reflection core", diagonal[1],
    [1, 0.995, 0.865], 98, 2.7, normal, [318, 327], [-4.13, 1.02]);
  reflection(paint, "Mirror - thin secondary reflection", diagonal[2],
    [1, 0.86, 0.30], 76, 4.5, screen, [318, 327], [-4.13, 1.02]);

  // These remain inside the existing face matte and avoid adding a larger glow silhouette.
  var gleam = [[0, -22], [3, -5], [22, -1], [4, 3], [0, 17], [-3, 4], [-24, 0], [-4, -3]];
  var glints = [
    { name: "Shoulder glint", center: [329, 139], time: 0.49 },
    { name: "Foot glint", center: [442, 442], time: 1.20 }
  ];
  for (var g = 0; g < glints.length; g += 1) {
    var hit = glints[g];
    var pulse = 'clamp(' + setting("Edge glints") + ', 0, 100) * Math.exp(-Math.pow((time - ' + hit.time + ') / 0.077, 2));';
    var glow = reflection(paint, "Mirror - " + hit.name + " halo", gleam, [1, 0.76, 0.24],
      70, 10, screen, hit.center, [-0.12, 0.14]);
    var tip = reflection(paint, "Mirror - " + hit.name, gleam, [1, 0.995, 0.92],
      90, 1.3, screen, hit.center, [-0.12, 0.14]);
    check(transform(glow, "Opacity"), pulse);
    check(transform(tip, "Opacity"), pulse);
  }

  control(front.layer("SHAPE CONTROLS"), "Rim high", [1, 0.94, 0.65, 1]);
  control(front.layer("SHAPE CONTROLS"), "Rim low", [0.95, 0.54, 0.07, 1]);
  side.layer("Narrow reflection on the sidewall").enabled = false;
  var sideRamp = side.layer("Side reflection").property("ADBE Effect Parade").property("Cast metal reflection");
  sideRamp.property("ADBE Ramp-0002").setValue([0.82, 0.82, 0.82, 1]);
  sideRamp.property("ADBE Ramp-0004").setValue([0.09, 0.09, 0.09, 1]);

  var stripe = [[4, -337], [48, -337], [29, -157], [4, -7], [-6, 154], [-40, 337],
    [-90, 337], [-62, 168], [-41, -15], [-20, -172]];
  var sideGlow = reflection(side, "Mirror - side softbox", stripe,
    [1, 1, 1], 90, 20, screen, [383, 317], [4.25, -0.86]);
  var sideCore = reflection(side, "Mirror - side hard edge", stripe,
    [1, 1, 1], 100, 3.5, normal, [396, 317], [4.25, -0.86]);
  check(transform(sideGlow, "Opacity"), 'clamp(' + setting("Side reflection strength") + ', 0, 100) * 0.8;');
  check(transform(sideCore, "Opacity"), 'clamp(' + setting("Side reflection strength") + ', 0, 100);');

  for (var n = 1; n <= shot.numLayers; n += 1) {
    var layer = shot.layer(n);
    var slice = /^Side (\d+)$/.exec(layer.name);
    if (!slice) continue;
    var depth = Number(slice[1]) / 68;
    var bright = Math.exp(-Math.pow((depth - 0.16) / 0.15, 2));
    var back = Math.exp(-Math.pow((depth - 0.82) / 0.13, 2));
    var tint = layer.property("ADBE Effect Parade").property("Bronze by depth");
    tint.property("ADBE Tint-0001").setValue([0.145 + bright * 0.11, 0.053 + bright * 0.044, 0.009, 1]);
    tint.property("ADBE Tint-0002").setValue([0.77 + bright * 0.23 + back * 0.09,
      0.52 + bright * 0.4 + back * 0.15, 0.098 + bright * 0.51 + back * 0.19, 1]);
  }

  for (var frame = 0; frame < Math.round(shot.duration * shot.frameRate); frame += 1) {
    var file = ("0000" + frame).slice(-4) + ".png";
    shot.saveFrameToPng(frame / shot.frameRate, new File(output.fsName + "/" + file));
  }
  preview.time = 13 / shot.frameRate;
  preview.openInViewer();
}());
