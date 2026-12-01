// Open a copy of the F v3 AEP named slot-digit-1-f-tilt.v1.aep with a render folder beside it.
(function () {
  var project = app.project;
  if (!project || !project.file || project.file.name !== "slot-digit-1-f-tilt.v1.aep") {
    throw new Error("Open the dedicated F tilt review project first.");
  }

  var source = null;
  var compName = "F Tilt - Transparent";
  for (var i = 1; i <= project.numItems; i += 1) {
    var item = project.item(i);
    if (item.name === compName) throw new Error("Use a fresh AEP copy for a rebuild.");
    if (item.name === "F Wide - Native After Effects") source = item;
  }
  if (!(source instanceof CompItem)) throw new Error("The native F v3 composition is missing.");
  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create the render folder beside the review project.");

  var size = 720;
  var fps = 30;
  var frames = 72;
  var duration = frames / fps;
  var folder = project.items.addFolder("F Tilt - Parts");

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function effect(layer, matchName, name) {
    var entry = layer.property("ADBE Effect Parade").addProperty(matchName);
    entry.name = name;
    return entry;
  }

  var front = source.duplicate();
  front.name = "F Tilt - Finished Front";
  front.parentFolder = folder;
  for (var f = 1; f <= front.numLayers; f += 1) {
    var layer = front.layer(f);
    if (/^(Extrusion \d+|Side reflection matte|Reflected gold on the sidewall)$/.test(layer.name)) {
      layer.enabled = false;
    }
  }

  var body = project.items.addComp("F Tilt - Side Profile", source.width, source.height, 1, duration, fps);
  body.parentFolder = folder;
  front.layer("GLYPH OUTLINE").copyToComp(body);
  var matte = body.layer(1);
  matte.outPoint = duration;
  var outline = matte.property("ADBE Root Vectors Group").property("Outline").property("ADBE Vectors Group");
  var path = outline.property("Contour").property("ADBE Vector Shape");
  path.expression = 'var p = comp("' + front.name + '").layer("GLYPH OUTLINE").content("Outline").content("Contour").path;\n' +
    "thisProperty.createPath(p.points(), p.inTangents(), p.outTangents(), p.isClosed());";
  if (path.expressionError) throw new Error(path.expressionError);
  var edge = outline.addProperty("ADBE Vector Graphic - Stroke");
  edge.property("ADBE Vector Stroke Width").expression = 'comp("' + front.name + '").layer("SHAPE CONTROLS").effect("Rim width")(1) + 2;';
  edge.property("ADBE Vector Stroke Color").setValue([1, 1, 1, 1]);
  edge.property("ADBE Vector Stroke Line Join").setValue(2);

  var paint = body.layers.addSolid([1, 1, 1], "Side reflection", source.width, source.height, 1, duration);
  var ramp = effect(paint, "ADBE Ramp", "Cast metal reflection");
  ramp.property("ADBE Ramp-0001").setValue([445, 470]);
  ramp.property("ADBE Ramp-0002").setValue([1, 1, 1, 1]);
  ramp.property("ADBE Ramp-0003").setValue([215, 233]);
  ramp.property("ADBE Ramp-0004").setValue([0.20, 0.20, 0.20, 1]);
  paint.setTrackMatte(matte, TrackMatteType.ALPHA);

  var shot = project.items.addComp(compName, size, size, 1, duration, fps);
  var rig = shot.layers.addNull(duration);
  rig.name = "TILT - X, Y, Z rotation";
  rig.comment = "Rotate the finished face and depth together. This is designed for the front arc.";
  rig.threeDLayer = true;
  transform(rig, "Anchor Point").setValue([0, 0, 0]);
  transform(rig, "Position").setValue([size / 2 - 2, size / 2 + 7, -5]);
  var depth = effect(rig, "ADBE Slider Control", "Depth in pixels").property(1);
  depth.setValue(98);

  function attach(comp, name, z) {
    var layer = shot.layers.add(comp);
    layer.name = name;
    layer.threeDLayer = true;
    layer.parent = rig;
    transform(layer, "Position").setValue([0, 0, z]);
    return layer;
  }

  // Planes share the path. Continuous depth sampling also keeps the far edge smooth on turns.
  var strips = 68;
  for (var s = strips; s >= 1; s -= 1) {
    var amount = s / strips;
    var slice = attach(body, "Side " + s, 0);
    slice.shy = true;
    transform(slice, "Position").expression = '[0, 0, thisComp.layer("' + rig.name + '").effect("Depth in pixels")(1) * ' + amount + "];";
    var shine = 0.24 * Math.exp(-Math.pow((amount - 0.105) / 0.07, 2)) +
      0.17 * Math.exp(-Math.pow((amount - 0.86) / 0.13, 2));
    var luminance = (1 - amount) * 0.15 + shine;
    var tint = effect(slice, "ADBE Tint", "Bronze by depth");
    tint.property("ADBE Tint-0001").setValue([0.17 + luminance, 0.055 + luminance * 0.40, 0.011 + luminance * 0.08, 1]);
    tint.property("ADBE Tint-0002").setValue([0.63 + luminance, 0.24 + luminance * 0.83, 0.042 + luminance * 0.25, 1]);
  }

  var face = attach(front, "Original gold finish", 0);
  face.timeRemapEnabled = true;
  face.outPoint = duration;
  face.property("ADBE Time Remapping").expression = "clamp(time - 0.28, 0, 29/30);";
  rig.moveToBeginning();
  shot.hideShyLayers = true;

  var poses = [
    [0, -8, 10, 0, 98],
    [13, -17, 31, -4, 102],
    [33, -5, -18, 2, 102],
    [49, -12, 14, -1, 100],
    [63, -8, 10, 0, 98],
    [71, -8, 10, 0, 98]
  ];
  var angles = [transform(rig, "Rotate X"), transform(rig, "Rotate Y"), transform(rig, "Rotate Z")];
  var scale = transform(rig, "Scale");
  for (var p = 0; p < poses.length; p += 1) {
    var pose = poses[p];
    var time = pose[0] / fps;
    for (var axis = 0; axis < angles.length; axis += 1) {
      angles[axis].setValueAtTime(time, pose[axis + 1]);
      angles[axis].setTemporalEaseAtKey(p + 1, [new KeyframeEase(0, 68)], [new KeyframeEase(0, 68)]);
    }
    scale.setValueAtTime(time, [pose[4], pose[4], pose[4]]);
  }

  var preview = project.items.addComp("F Tilt - Preview", size, size, 1, duration, fps);
  preview.layers.addSolid([0.052, 0.079, 0.125], "Navy", size, size, 1, duration);
  preview.layers.add(shot);
  for (var frame = 0; frame < frames; frame += 1) {
    var number = ("0000" + frame).slice(-4);
    shot.saveFrameToPng(frame / fps, new File(output.fsName + "/" + number + ".png"));
  }
  preview.openInViewer();
}());
