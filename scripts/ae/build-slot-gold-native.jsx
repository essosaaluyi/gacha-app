// After Effects 2026. Run from File > Scripts > Run Script File in an empty project.
// Save and reopen so the JavaScript expression engine is active for the new project.
(function () {
  var project = app.project;
  if (project && (project.file || project.numItems > 0)) {
    throw new Error("Open an empty After Effects project before running the gold text builder.");
  }
  if (!project) project = app.newProject();
  if (!project) return;

  var size = 640;
  var fps = 30;
  var center = [302, 303];
  var lookName = "SHAPE CONTROLS";
  var inputName = "TEXT INPUT";
  var paletteName = "COLOR AND SWEEP CONTROLS";
  var mainName = "Gold Slot Text";
  project.bitsPerChannel = 16;
  project.expressionEngine = "javascript-1.0";

  function comp(name) {
    return project.items.addComp(name, size, size, 1, 1, fps);
  }

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function textProperty(layer) {
    return layer.property("ADBE Text Properties").property("ADBE Text Document");
  }

  function addEffect(layer, matchName, name) {
    var effect = layer.property("ADBE Effect Parade").addProperty(matchName);
    effect.name = name;
    return effect;
  }

  function colorControl(layer, name, color) {
    addEffect(layer, "ADBE Color Control", name).property(1).setValue(color.concat(1));
  }

  function slider(layer, name, value) {
    var property = addEffect(layer, "ADBE Slider Control", name).property(1);
    property.setValue(value);
    return property;
  }

  function control(layerName, name) {
    return 'thisComp.layer("' + layerName + '").effect("' + name + '")(1).value';
  }

  function array(value) {
    return "[" + value.join(",") + "]";
  }

  function pin(layer, name) {
    layer.name = name;
    layer.moveToBeginning();
    layer.selected = false;
  }

  function lightRibbon(target, name, width, height, point, degrees, feather, colorExpression) {
    var layer = target.layers.addShape();
    layer.name = name;
    var vectors = layer.property("ADBE Root Vectors Group");
    var path = vectors.addProperty("ADBE Vector Shape - Rect");
    path.property("ADBE Vector Rect Size").setValue([width, height]);
    var fill = vectors.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").expression = colorExpression;
    transform(layer, "Position").setValue(point);
    transform(layer, "Rotate Z").setValue(degrees);
    addEffect(layer, "ADBE Gaussian Blur 2", "Softness").property(1).setValue(feather);
    return layer;
  }

  function gradient(target, name, start, end, high, low) {
    var layer = target.layers.addSolid([1, 1, 1], name, size, size, 1, 1);
    var ramp = addEffect(layer, "ADBE Ramp", "Metal reflection");
    ramp.property("ADBE Ramp-0001").setValue(start);
    ramp.property("ADBE Ramp-0002").expression = high;
    ramp.property("ADBE Ramp-0003").setValue(end);
    ramp.property("ADBE Ramp-0004").expression = low;
    return layer;
  }

  var facePaint = comp("Gold Face Finish");
  var palette = facePaint.layers.addNull();
  palette.name = paletteName;
  colorControl(palette, "Face top", [1, 0.88, 0.54]);
  colorControl(palette, "Face base", [0.74, 0.34, 0.052]);
  colorControl(palette, "Dark reflection", [0.42, 0.17, 0.033]);
  colorControl(palette, "Gold reflection", [1, 0.80, 0.36]);
  colorControl(palette, "Sweep color", [1, 0.94, 0.74]);
  slider(palette, "Sweep intensity", 62);
  var travel = slider(palette, "Sweep position", 0);
  travel.setValueAtTime(4 / fps, 0);
  travel.setValueAtTime(25 / fps, 100);

  gradient(facePaint, "Gold lacquer", [200, 110], [468, 520],
    control(paletteName, "Face top"), control(paletteName, "Face base"));
  var dark = lightRibbon(facePaint, "Dark reflected horizon", 1000, 76, [320, 294], -7, 27,
    control(paletteName, "Dark reflection"));
  dark.blendingMode = BlendingMode.MULTIPLY;
  transform(dark, "Opacity").setValue(49);
  var bounce = lightRibbon(facePaint, "Warm lower reflection", 1000, 82, [320, 368], -7, 29,
    control(paletteName, "Gold reflection"));
  bounce.blendingMode = BlendingMode.SCREEN;
  transform(bounce, "Opacity").setValue(63);
  var sweep = lightRibbon(facePaint, "Diagonal light sweep", 41, 1000, [-220, 320], 25, 16,
    control(paletteName, "Sweep color"));
  sweep.blendingMode = BlendingMode.SCREEN;
  transform(sweep, "Position").expression =
    "[ease(" + control(paletteName, "Sweep position") + ", 0, 100, -220, 860), 320]";
  transform(sweep, "Opacity").expression = "clamp(" + control(paletteName, "Sweep intensity") + ", 0, 100)";
  pin(palette, paletteName);

  var title = comp(mainName);
  var input = title.layers.addText("1");
  input.name = inputName;
  var sourceText = textProperty(input);
  var document = sourceText.value;
  document.font = "Georgia-Bold";
  document.fontSize = 680;
  document.tracking = 40;
  document.applyFill = true;
  document.applyStroke = false;
  document.fillColor = [1, 1, 1];
  sourceText.setValue(document);
  input.enabled = false;
  input.comment = "Edit this Source Text or font. The visible layers follow it.";

  var look = title.layers.addNull();
  look.name = lookName;
  slider(look, "Extrusion depth", 45);
  slider(look, "Rim width", 25);
  slider(look, "Keyline width", 12);
  colorControl(look, "Rim high", [1, 0.9, 0.59]);
  colorControl(look, "Rim low", [0.66, 0.33, 0.055]);
  colorControl(look, "Enamel", [0.19, 0.073, 0.025]);
  colorControl(look, "Inner bevel", [0.98, 0.71, 0.29]);
  colorControl(look, "Side front", [0.66, 0.35, 0.092]);
  colorControl(look, "Side back", [0.31, 0.12, 0.022]);

  var extent = 'var bounds = thisComp.layer("' + inputName + '").sourceRectAtTime(time, false);\n';
  var scale = extent + "var fit = Math.min(370/Math.max(1,bounds.height), 492/Math.max(1,bounds.width))*100;\n[fit, fit]";
  var anchor = extent + "[bounds.left + bounds.width/2, bounds.top + bounds.height/2]";
  var white = "[1, 1, 1]";
  var rim = "Math.max(0, " + control(lookName, "Rim width") + ")";
  var keyline = "Math.max(0, " + control(lookName, "Keyline width") + ")";
  var enamel = control(lookName, "Enamel");

  function textPass(name, width, color, offset) {
    var layer = input.duplicate();
    layer.name = name;
    layer.enabled = true;
    layer.moveToBeginning();
    layer.shy = true;
    var copy = 'var copy = thisComp.layer("' + inputName + '").text.sourceText;\n' +
      'var style = thisComp.layer("' + inputName + '").text.sourceText.getStyleAt(0, time);\n';
    var fit = extent + "var fit = Math.min(370/Math.max(1,bounds.height), 492/Math.max(1,bounds.width));\n";
    var source = textProperty(layer);
    source.expression = copy + fit + "var ink = (" + color + ").slice(0, 3);\n" +
      "style.setText(copy.toString()).setApplyFill(true).setFillColor(ink)" +
      ".setApplyStroke(" + (width !== "0") + ").setStrokeColor(ink)" +
      ".setStrokeWidth(Math.max(0.01, (" + width + ")/fit))";
    transform(layer, "Anchor Point").expression = anchor;
    transform(layer, "Scale").expression = scale;
    transform(layer, "Position").expression = "var depth = clamp(" + control(lookName, "Extrusion depth") +
      ", 0, 72);\n" + array(center) + " + [depth*0.65, depth]*" + offset;
    source.valueAtTime(0, false);
    if (source.expressionError) throw new Error(name + ": " + source.expressionError);
    return layer;
  }

  var steps = 24;
  for (var step = steps; step > 0; step -= 1) {
    var fraction = step / steps;
    var side = "linear(" + fraction + ", 0, 1, " + control(lookName, "Side front") + ", " +
      control(lookName, "Side back") + ")";
    textPass("Extrusion " + step, "(" + rim + " + 4)", side, fraction);
  }
  textPass("Bronze perimeter", "(" + rim + " + 5)", enamel, 0);
  var rimMask = textPass("Rim matte", rim, white, 0);
  var goldRim = gradient(title, "Outer gold bevel", [190, 105], [550, 541],
    control(lookName, "Rim high"), control(lookName, "Rim low"));
  goldRim.setTrackMatte(rimMask, TrackMatteType.ALPHA);
  textPass("Dark enamel separator", keyline, enamel, 0);
  textPass("Inner bevel", "(" + keyline + " * 0.43)", control(lookName, "Inner bevel"), 0);
  var faceMask = textPass("Face matte", "0", white, 0);
  var face = title.layers.add(facePaint);
  face.name = "Gold face and moving reflection";
  face.setTrackMatte(faceMask, TrackMatteType.ALPHA);
  pin(look, lookName);
  pin(input, inputName);
  title.hideShyLayers = true;
  title.time = 0;

  var preview = comp("Preview on Navy");
  preview.layers.addSolid([0.039, 0.061, 0.094], "Preview background", size, size, 1, 1);
  preview.layers.add(title);
  preview.time = 15 / fps;
  preview.openInViewer();
  project.saveWithDialog();
}());
