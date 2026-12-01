// Run in a fresh copy of slot-gold-native-v1.aep named slot-one-shape-review.v1.aep.
// Create a render folder beside the copy before running. Save the resulting project in AE.
(function () {
  var project = app.project;
  if (!project || !project.file || project.file.name !== "slot-one-shape-review.v1.aep") {
    throw new Error("Open the shape review copy of the gold text project first.");
  }

  var master = null;
  for (var item = 1; item <= project.numItems; item += 1) {
    var candidate = project.item(item);
    if (candidate.name === "Gold Slot Text") master = candidate;
    if (candidate.name === "One Shape Comparison") throw new Error("Use a fresh project copy for a rebuild.");
  }
  if (!master || !(master instanceof CompItem)) throw new Error("Gold Slot Text is missing.");
  var finish = master.layer("Gold face and moving reflection").source;
  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create the review copy's render folder first.");

  // Each vertex contains x, y, then optional incoming and outgoing tangent offsets.
  var designs = [
    { key: "B", name: "Diagonal, no foot", points: [
      [159, 208], [266, 118], [332, 118], [353, 139], [353, 488],
      [221, 488], [221, 245], [159, 272]
    ] },
    { key: "C", name: "Square, broad base", points: [
      [151, 162], [230, 162], [230, 118], [355, 118], [370, 133], [370, 413],
      [441, 413], [463, 435], [463, 468], [443, 488], [144, 488],
      [123, 467], [123, 423], [230, 423], [230, 236], [151, 236]
    ] },
    { key: "D", name: "Forward lean", points: [
      [148, 195], [289, 118], [386, 118], [365, 154], [296, 421], [347, 421],
      [329, 488], [151, 488], [169, 429], [200, 429], [243, 250], [165, 281]
    ] },
    { key: "E", name: "Curved shoulder and foot", points: [
      [142, 183, 0, 0, 60, -12], [273, 118, -30, 32, 0, 0], [330, 118, 0, 0, 12, 18],
      [336, 168, 5, -20, -13, 58], [321, 329, 0, -59, 0, 47],
      [350, 425, -20, -13, 21, 14], [423, 418, -20, 14, 15, 7],
      [452, 460, 2, -13, -8, 13], [370, 488, 39, 0, -36, 0],
      [276, 478, 25, 2, -39, -2], [153, 484, 38, -5, -12, -15],
      [170, 422, -23, 10, 25, 18], [228, 401, -13, 19, 11, -23],
      [239, 238, 0, 42, -26, 17], [166, 263, 16, 0, -13, -21]
    ] },
    { key: "F", name: "Blade shoulder, angled base", points: [
      [116, 225], [320, 118], [389, 158], [375, 194], [357, 415],
      [435, 394], [462, 438], [432, 488], [148, 488], [118, 448],
      [232, 420], [247, 238], [149, 275]
    ] }
  ];

  var parts = project.items.addFolder("Editable One Outlines");
  var baseName = "GLYPH OUTLINE";
  var toneName = "SHAPE CONTROLS";
  var outlineLink = 'var contour = thisComp.layer("' + baseName + '").content("Outline").content("Contour").path;\n' +
    "thisProperty.createPath(contour.points(), contour.inTangents(), contour.outTangents(), true);";

  function transform(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }

  function tone(name) {
    return 'thisComp.layer("' + toneName + '").effect("' + name + '")(1).value';
  }

  function originalOutline(points) {
    var shape = new Shape();
    var minimum = 640;
    var maximum = 0;
    for (var i = 0; i < points.length; i += 1) {
      minimum = Math.min(minimum, points[i][0]);
      maximum = Math.max(maximum, points[i][0]);
    }
    var shift = 302 - (minimum + maximum) / 2;
    var vertices = [];
    var incoming = [];
    var outgoing = [];
    for (var j = 0; j < points.length; j += 1) {
      var point = points[j];
      vertices.push([point[0] + shift, point[1]]);
      incoming.push([point[2] || 0, point[3] || 0]);
      outgoing.push([point[4] || 0, point[5] || 0]);
    }
    shape.vertices = vertices;
    shape.inTangents = incoming;
    shape.outTangents = outgoing;
    shape.closed = true;
    return shape;
  }

  function shapePass(comp, name, shape, color, width, fraction) {
    var layer = comp.layers.addShape();
    layer.name = name;
    layer.shy = name !== baseName;
    transform(layer, "Position").setValue([0, 0]);
    if (fraction) {
      transform(layer, "Position").expression = "var depth = clamp(" + tone("Extrusion depth") + ", 0, 72);\n" +
        "[depth * 0.65 * " + fraction + ", depth * " + fraction + "];";
    }
    var vectors = layer.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
    vectors.name = "Outline";
    var contents = vectors.property("ADBE Vectors Group");
    var path = contents.addProperty("ADBE Vector Shape - Group");
    path.name = "Contour";
    var property = path.property("ADBE Vector Shape");
    property.setValue(shape);
    if (name !== baseName) {
      property.expression = outlineLink;
      if (property.expressionError) throw new Error(name + ": " + property.expressionError);
    }

    var fill = contents.addProperty("ADBE Vector Graphic - Fill");
    fill.property("ADBE Vector Fill Color").expression = color;
    if (width) {
      var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");
      stroke.property("ADBE Vector Stroke Width").expression = width;
      stroke.property("ADBE Vector Stroke Color").expression = color;
      stroke.property("ADBE Vector Stroke Line Join").setValue(2);
    }
    return layer;
  }

  function build(design) {
    var comp = project.items.addComp(design.key + " - " + design.name, master.width, master.height,
      1, master.duration, master.frameRate);
    comp.parentFolder = parts;
    var shape = originalOutline(design.points);
    var white = "[1, 1, 1, 1]";
    var rim = "Math.max(0, " + tone("Rim width") + ")";
    var enamel = tone("Enamel");
    var keyline = "Math.max(0, " + tone("Keyline width") + ")";
    master.layer(toneName).copyToComp(comp);
    var controls = comp.layer(1);
    var faceMatte = shapePass(comp, baseName, shape, white, null, 0);
    faceMatte.comment = "Edit Contents > Outline > Contour. All finish layers follow this path.";
    var steps = 24;
    for (var step = steps; step > 0; step -= 1) {
      var depth = step / steps;
      var side = "linear(" + depth + ", 0, 1, " + tone("Side front") + ", " + tone("Side back") + ")";
      shapePass(comp, "Extrusion " + step, shape, side, rim + " + 4", depth);
    }
    shapePass(comp, "Bronze perimeter", shape, enamel, rim + " + 5", 0);
    var rimMatte = shapePass(comp, "Rim matte", shape, white, rim, 0);
    master.layer("Outer gold bevel").copyToComp(comp);
    comp.layer(1).setTrackMatte(rimMatte, TrackMatteType.ALPHA);
    shapePass(comp, "Dark enamel separator", shape, enamel, keyline, 0);
    shapePass(comp, "Inner bevel", shape, tone("Inner bevel"), keyline + " * 0.43", 0);
    var face = comp.layers.add(finish);
    face.name = "Gold face and moving reflection";
    face.setTrackMatte(faceMatte, TrackMatteType.ALPHA);
    controls.moveToBeginning();
    faceMatte.moveToBeginning();
    comp.hideShyLayers = true;
    return comp;
  }

  var samples = [{ key: "A", name: "Previous", comp: master }];
  for (var n = 0; n < designs.length; n += 1) {
    samples.push({ key: designs[n].key, name: designs[n].name, comp: build(designs[n]) });
  }

  var sheet = project.items.addComp("One Shape Comparison", 1500, 1030, 1, master.duration, master.frameRate);
  sheet.layers.addSolid([0.047, 0.063, 0.092], "Navy background", sheet.width, sheet.height, 1, sheet.duration);

  function label(text, x, y, size, color) {
    var layer = sheet.layers.addText(text);
    var property = layer.property("ADBE Text Properties").property("ADBE Text Document");
    var value = property.value;
    value.font = "SegoeUI-Semibold";
    value.fontSize = size;
    value.fillColor = color;
    value.justification = ParagraphJustification.LEFT_JUSTIFY;
    property.setValue(value);
    transform(layer, "Position").setValue([x, y]);
  }

  function sampleLayer(sample, x, y, scale, name) {
    var layer = sheet.layers.add(sample.comp);
    layer.name = sample.key + " " + name;
    transform(layer, "Position").setValue([x, y]);
    transform(layer, "Scale").setValue([scale, scale]);
  }

  label("Gold 1   Shape comparison", 38, 63, 38, [0.96, 0.96, 0.99]);
  for (var index = 0; index < samples.length; index += 1) {
    var sample = samples[index];
    var left = 38 + index % 3 * 481;
    var top = 100 + Math.floor(index / 3) * 452;
    var card = sheet.layers.addSolid([0.082, 0.105, 0.147], sample.key + " panel", 462, 431, 1, sheet.duration);
    transform(card, "Position").setValue([left + 231, top + 215.5]);
    label(sample.key, left + 20, top + 42, 29, [1, 0.80, 0.42]);
    label(sample.name, left + 63, top + 41, 24, [0.91, 0.93, 0.97]);
    sampleLayer(sample, left + 222, top + 221, 66, "large");
    sampleLayer(sample, left + 403, top + 346, 100 * 48 / 370, "small");
    label("48 px", left + 380, top + 404, 15, [0.70, 0.76, 0.85]);
  }

  for (var frame = 0; frame < samples.length; frame += 1) {
    var proof = samples[frame];
    proof.comp.saveFrameToPng(0, new File(output.fsName + "/" + proof.key.toLowerCase() + ".png"));
  }
  sheet.saveFrameToPng(0, new File(output.parent.fsName + "/comparison.v1.png"));
  sheet.openInViewer();
}());
