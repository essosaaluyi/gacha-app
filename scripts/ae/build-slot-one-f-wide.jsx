// Run in a copy of the shape review named slot-digit-1-f-ae.v3.aep. Keep a render folder beside it.
(function () {
  var project = app.project;
  if (!project || !project.file || project.file.name !== "slot-digit-1-f-ae.v3.aep") {
    throw new Error("Open the dedicated F review copy before running this script.");
  }

  var original = null;
  var name = "F Wide - Native After Effects";
  for (var i = 1; i <= project.numItems; i += 1) {
    var item = project.item(i);
    if (item.name === name) throw new Error("Use a fresh copy to rebuild the F review.");
    if (item.name === "F - Blade shoulder, angled base") original = item;
  }
  if (!(original instanceof CompItem)) throw new Error("The selected F outline is missing.");
  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create the render folder beside the AEP first.");

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function control(layer, name, value) {
    layer.property("ADBE Effect Parade").property(name).property(1).setValue(value);
  }

  function effect(layer, matchName, label) {
    var entry = layer.property("ADBE Effect Parade").addProperty(matchName);
    entry.name = label;
    return entry;
  }

  function reflection(comp, title, points, rgb, opacity, blend, blur, distortion) {
    var layer = comp.layers.addShape();
    layer.name = title;
    var outlines = layer.property("ADBE Root Vectors Group");
    var contour = outlines.addProperty("ADBE Vector Shape - Group");
    var shape = new Shape();
    shape.vertices = points;
    shape.closed = true;
    contour.property("ADBE Vector Shape").setValue(shape);
    var fill = outlines.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").setValue(rgb.concat(1));
    transform(layer, "Position").setValue([0, 0]);
    transform(layer, "Opacity").setValue(opacity);
    layer.blendingMode = blend;
    if (distortion) {
      var turb = effect(layer, "ADBE Turbulent Displace", "Reflected surface irregularity");
      turb.property("ADBE Turbulent Displace-0002").setValue(distortion);
      turb.property("ADBE Turbulent Displace-0003").setValue(38);
    }
    if (blur) effect(layer, "ADBE Gaussian Blur 2", "Reflection softness").property(1).setValue(blur);
    return layer;
  }

  var glyph = original.duplicate();
  glyph.name = name;
  glyph.parentFolder = project.rootFolder;

  var look = glyph.layer("SHAPE CONTROLS");
  control(look, "Extrusion depth", 39);
  control(look, "Rim width", 22);
  control(look, "Keyline width", 8);
  control(look, "Rim high", [1, 0.83, 0.47, 1]);
  control(look, "Rim low", [0.80, 0.30, 0.027, 1]);
  control(look, "Enamel", [0.19, 0.049, 0.012, 1]);
  control(look, "Inner bevel", [1, 0.64, 0.14, 1]);
  control(look, "Side front", [0.59, 0.24, 0.045, 1]);
  control(look, "Side back", [0.28, 0.077, 0.014, 1]);

  var face = glyph.layer("Gold face and moving reflection");
  var paint = face.source.duplicate();
  paint.name = "F Wide - Reflected Gold Face";
  face.replaceSource(paint, false);
  var palette = paint.layer("COLOR AND SWEEP CONTROLS");
  control(palette, "Face top", [1, 0.78, 0.27, 1]);
  control(palette, "Face base", [0.73, 0.28, 0.024, 1]);
  control(palette, "Dark reflection", [0.40, 0.10, 0.02, 1]);
  control(palette, "Gold reflection", [1, 0.65, 0.12, 1]);
  control(palette, "Sweep color", [1, 0.955, 0.73, 1]);
  control(palette, "Sweep intensity", 70);

  var dark = paint.layer("Dark reflected horizon");
  transform(dark, "Position").setValue([320, 305]);
  transform(dark, "Rotate Z").setValue(-23);
  transform(dark, "Opacity").setValue(50);
  dark.property("ADBE Root Vectors Group").property(1).property("ADBE Vector Rect Size").setValue([1000, 110]);
  var warm = paint.layer("Warm lower reflection");
  transform(warm, "Position").setValue([320, 433]);
  transform(warm, "Rotate Z").setValue(-17);
  transform(warm, "Opacity").setValue(38);

  reflection(paint, "Upper softbox", [[86, 234], [272, 143], [336, 142],
    [342, 178], [292, 221], [196, 250], [134, 282]], [1, 0.91, 0.66], 86,
    BlendingMode.SCREEN, 21, 16);
  reflection(paint, "Long warm box", [[202, 509], [230, 426], [288, 370],
    [318, 316], [372, 263], [375, 307], [325, 379], [307, 456], [276, 530]],
    [1, 0.81, 0.39], 83, BlendingMode.ADD, 14, 24);
  reflection(paint, "Broken narrow reflection", [[232, 429], [265, 381], [293, 352],
    [306, 313], [344, 285], [327, 322], [306, 373], [280, 401], [271, 466], [248, 486]],
    [1, 0.94, 0.68], 60, BlendingMode.SCREEN, 12, 13);
  reflection(paint, "Warm bounce at the foot", [[318, 501], [349, 476], [426, 452],
    [479, 424], [503, 464], [456, 484], [380, 514]], [1, 0.64, 0.13], 75,
    BlendingMode.SCREEN, 15, 15);
  var sweep = paint.layer("Diagonal light sweep");
  sweep.moveToBeginning();
  palette.moveToBeginning();

  var rear = glyph.layer("Extrusion 22").duplicate();
  rear.name = "Side reflection matte";
  var wall = reflection(glyph, "Reflected gold on the sidewall", [[145, 350], [236, 303], [330, 284],
    [372, 367], [478, 482], [523, 527], [463, 560], [391, 526], [346, 458], [211, 373]],
    [1, 0.59, 0.17], 74, BlendingMode.SCREEN, 25, 15);
  wall.moveBefore(glyph.layer("Extrusion 1"));
  wall.setTrackMatte(rear, TrackMatteType.ALPHA);
  wall.shy = true;

  var edgeMatte = glyph.layer("Inner bevel").duplicate();
  edgeMatte.name = "Edge reflection matte";
  var edge = reflection(glyph, "Champagne rim reflections", [[117, 232], [348, 132],
    [392, 148], [364, 243], [354, 296], [316, 314], [323, 221], [185, 257]],
    [1, 0.90, 0.63], 83, BlendingMode.SCREEN, 22, 0);
  edge.moveBefore(glyph.layer("Inner bevel"));
  edge.setTrackMatte(edgeMatte, TrackMatteType.ALPHA);
  edge.shy = true;

  var preview = project.items.addComp("F Wide - Preview", glyph.width, glyph.height,
    1, glyph.duration, glyph.frameRate);
  preview.layers.addSolid([0.048, 0.071, 0.113], "Navy", glyph.width, glyph.height, 1, glyph.duration);
  preview.layers.add(glyph);

  for (var frame = 0; frame < Math.round(glyph.duration * glyph.frameRate); frame += 1) {
    var number = ("0000" + frame).slice(-4);
    glyph.saveFrameToPng(frame / glyph.frameRate, new File(output.fsName + "/" + number + ".png"));
  }
  preview.openInViewer();
}());
