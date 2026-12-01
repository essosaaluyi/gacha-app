// Run in a copy of the tilt v1 project named slot-digit-1-f-tilt.v2.aep.
(function () {
  var project = app.project;
  if (!project || !project.file || project.file.name !== "slot-digit-1-f-tilt.v2.aep") {
    throw new Error("Open the dedicated gold refinement copy first.");
  }

  function comp(name) {
    for (var i = 1; i <= project.numItems; i += 1) {
      var entry = project.item(i);
      if (entry instanceof CompItem && entry.name === name) return entry;
    }
    return null;
  }

  var shot = comp("F Tilt - Transparent");
  var front = comp("F Tilt - Finished Front");
  var body = comp("F Tilt - Side Profile");
  var preview = comp("F Tilt - Preview");
  if (!shot || !front || !body || !preview) throw new Error("Tilt v1 compositions are missing.");
  if (shot.layer("GOLD MATERIAL CONTROLS")) throw new Error("Start from a fresh copy of tilt v1.");
  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create the render folder beside the project.");
  var duration = shot.duration;

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function effect(layer, matchName, label) {
    var entry = layer.property("ADBE Effect Parade").addProperty(matchName);
    entry.name = label;
    return entry;
  }

  function durationOf(target) {
    var previousEnd = target.duration;
    target.duration = duration;
    for (var i = 1; i <= target.numLayers; i += 1) {
      var layer = target.layer(i);
      if (layer.outPoint >= previousEnd - target.frameDuration / 2) layer.outPoint = duration;
    }
  }

  function plate(name, reference) {
    var result = project.items.addComp(name, reference.width, reference.height, 1, duration, shot.frameRate);
    result.parentFolder = front.parentFolder;
    return result;
  }

  function expression(property, source, label) {
    property.expression = source;
    property.valueAtTime(13 / shot.frameRate, false);
    if (property.expressionError) throw new Error(label + ": " + property.expressionError);
  }

  function reflection(target, name, points, color, mix, softness, mode) {
    var layer = target.layers.addShape();
    layer.name = name;
    var contents = layer.property("ADBE Root Vectors Group");
    var path = contents.addProperty("ADBE Vector Shape - Group");
    var shape = new Shape();
    shape.vertices = points;
    shape.closed = true;
    path.property("ADBE Vector Shape").setValue(shape);
    var fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue(color.concat(1));
    layer.blendingMode = mode;
    transform(layer, "Opacity").setValue(mix);
    effect(layer, "ADBE Gaussian Blur 2", "Reflection softness").property(1).setValue(softness);
    return layer;
  }

  var controls = shot.layers.addNull(duration);
  controls.name = "GOLD MATERIAL CONTROLS";
  controls.comment = "Tweak the angle response, surface gloss variation and side reflection independently.";
  effect(controls, "ADBE Slider Control", "Angle response").property(1).setValue(100);
  effect(controls, "ADBE Slider Control", "Gloss variation").property(1).setValue(47);
  effect(controls, "ADBE Slider Control", "Side reflection strength").property(1).setValue(73);

  var master = 'comp("' + shot.name + '")';
  var rig = master + '.layer("TILT - X, Y, Z rotation").transform';
  function setting(name) {
    return master + '.layer("' + controls.name + '").effect("' + name + '")(1).value';
  }
  var tilt = 'var response = clamp(' + setting("Angle response") + ', 0, 160) / 100;\n' +
    'var turn = (' + rig + '.yRotation.valueAtTime(time) - 10) * response;\n' +
    'var pitch = (' + rig + '.xRotation.valueAtTime(time) + 8) * response;\n';

  // Position in material space so the source stays approximately fixed in world space.
  function move(layer, x, y) {
    expression(transform(layer, "Position"), tilt + '[value[0] + turn * ' + x +
      ', value[1] + pitch * ' + y + '];', layer.name);
  }

  var finish = front.layer("Gold face and moving reflection");
  var paint = finish.source.duplicate();
  paint.name = "F Gold - Finish with Angle Response";
  paint.parentFolder = front.parentFolder;
  durationOf(paint);
  durationOf(front);
  finish.replaceSource(paint, false);
  finish.outPoint = duration;
  var face = shot.layer("Original gold finish");
  face.timeRemapEnabled = false;
  face.outPoint = duration;
  paint.layer("Diagonal light sweep").enabled = false;

  // The grayscale pattern only modulates the highlight, leaving the underlying gold opaque.
  var gloss = plate("F Gold - Gloss Variation Matte", paint);
  gloss.layers.addSolid([1, 1, 1], "Even polish", gloss.width, gloss.height, 1, duration);
  var texture = gloss.layers.addSolid([0.5, 0.5, 0.5], "Fine directional gloss", 920, 1680, 1, duration);
  effect(texture, "ADBE Fractal Noise", "Soft texture in the reflected light");
  transform(texture, "Scale").setValue([89, 42]);
  expression(transform(texture, "Opacity"), 'clamp(' + setting("Gloss variation") + ', 0, 70);', texture.name);
  var glossLayer = paint.layers.add(gloss);
  glossLayer.name = "Gloss variation - reflection only";

  var faceReflections = [
    ["Upper softbox", -1.22, -0.8, 86],
    ["Long warm box", -2.02, 1.4, 79],
    ["Broken narrow reflection", -2.7, 0.85, 59],
    ["Warm bounce at the foot", 0.7, -0.52, 61]
  ];
  for (var i = 0; i < faceReflections.length; i += 1) {
    var setup = faceReflections[i];
    var band = paint.layer(setup[0]);
    transform(band, "Opacity").setValue(setup[3]);
    move(band, setup[1], setup[2]);
    band.setTrackMatte(glossLayer, TrackMatteType.LUMA);
  }

  var specular = reflection(paint, "Champagne specular - angle linked", [[170, -330], [216, -330],
    [-89, 330], [-137, 330], [-78, 202], [-10, 79], [49, -72]],
    [1, 0.93, 0.73], 51, 15, BlendingMode.SCREEN);
  transform(specular, "Position").setValue([319, 320]);
  expression(transform(specular, "Opacity"), tilt + 'clamp(value + turn * 0.54 + pitch * 0.72, 25, 74);', specular.name);
  move(specular, -4.15, 1.1);
  specular.setTrackMatte(glossLayer, TrackMatteType.LUMA);

  // The body matte stays on the original layer so the silhouette alpha is identical.
  var side = plate("F Gold - Side Reflection Plate", body);
  var sideBase = body.layer("Side reflection");
  sideBase.copyToComp(side);
  var sidePaint = side.layer(1);
  sidePaint.removeTrackMatte();
  sidePaint.enabled = true;
  var baseRamp = sidePaint.property("ADBE Effect Parade").property("Cast metal reflection");
  baseRamp.property("ADBE Ramp-0002").setValue([0.79, 0.79, 0.79, 1]);
  baseRamp.property("ADBE Ramp-0004").setValue([0.15, 0.15, 0.15, 1]);
  sideBase.property("ADBE Effect Parade").property("Cast metal reflection").remove();
  sideBase.replaceSource(side, false);

  var sideGlint = reflection(side, "Narrow reflection on the sidewall", [[-135, -340], [-102, -340],
    [180, 340], [134, 340], [39, 99], [-24, -41]], [0.94, 0.94, 0.94], 72, 22, BlendingMode.SCREEN);
  transform(sideGlint, "Position").setValue([373, 320]);
  move(sideGlint, 4.45, -0.8);
  expression(transform(sideGlint, "Opacity"), tilt + 'clamp(' + setting("Side reflection strength") +
    ', 0, 100) * (0.62 + Math.min(0.38, Math.abs(turn) / 52));', sideGlint.name);

  var rim = front.layer("Champagne rim reflections");
  move(rim, -0.58, 0.72);

  for (var frame = 0; frame < Math.round(duration * shot.frameRate); frame += 1) {
    var file = ("0000" + frame).slice(-4) + ".png";
    shot.saveFrameToPng(frame / shot.frameRate, new File(output.fsName + "/" + file));
  }
  preview.time = 13 / shot.frameRate;
  preview.openInViewer();
}());
