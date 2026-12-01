// Open the saved cut-in v1 project, then run this from File > Scripts > Run Script File.
(function () {
  var root = File($.fileName).parent.parent.parent;
  var output = new Folder(root.fsName + "/outputs/after-effects/bucha-cutin-v2");
  var portrait = new File(output.fsName + "/assets/mami.png");
  var destination = new File(output.fsName + "/bucha-style-cutin-v2.aep");
  var project = app.project;
  if (!project.file || project.file.name !== "bucha-style-cutin-v1.aep" || project.dirty) {
    throw new Error("Open the saved, unmodified bucha-style-cutin-v1.aep first.");
  }
  if (!portrait.exists || destination.exists) {
    throw new Error("Prepare the v2 folder with assets/mami.png and an unused destination.");
  }

  function projectItem(name) {
    for (var i = 1; i <= project.numItems; i += 1) {
      var item = project.item(i);
      if (item.name === name) return item;
    }
    throw new Error("Missing project item: " + name);
  }

  var main = projectItem("01 - CUT-IN | transparent master");
  var motion = projectItem("05 - Coins and glints");
  var source = projectItem("Mami | replaceable source art");
  var preview = projectItem("00 - PREVIEW | on charcoal");
  var scatter = main.layer("Spinning coins | front");
  var layerCount = motion.numLayers;
  var originalLayers = [];
  for (var n = 1; n <= layerCount; n += 1) originalLayers.push(motion.layer(n));

  // Assign the new filename before making any changes to the open project.
  project.save(destination);
  source.replace(portrait);
  source.name = "Mami | replaceable source art";

  function property(layer, matchName) {
    return layer.property("ADBE Transform Group").property("ADBE " + matchName);
  }

  function shape(comp, name) {
    var layer = comp.layers.addShape();
    layer.name = name;
    property(layer, "Position").setValue([0, 0]);
    return layer;
  }

  function group(layer, name) {
    var vectors = layer.property("ADBE Root Vectors Group");
    var created = vectors.addProperty("ADBE Vector Group");
    created.name = name;
    created.moveTo(1);
    return vectors.property(1).property("ADBE Vectors Group");
  }

  function fill(shapes, color, opacity) {
    var paint = shapes.addProperty("ADBE Vector Graphic - Fill");
    paint.property("ADBE Vector Fill Color").setValue(color);
    paint.property("ADBE Vector Fill Opacity").setValue(opacity);
  }

  function oval(layer, name, size, color, opacity) {
    var shapes = group(layer, name);
    var path = shapes.addProperty("ADBE Vector Shape - Ellipse");
    path.property("ADBE Vector Ellipse Size").setValue(size);
    path.property("ADBE Vector Ellipse Position").setValue([96, 96]);
    fill(shapes, color, opacity);
  }

  function rays(layer) {
    var shapes = group(layer, "Four tapered rays");
    var path = new Shape();
    path.vertices = [[57, 96], [91, 92], [96, 71], [101, 92], [133, 96], [101, 100], [96, 123], [91, 100]];
    path.closed = true;
    shapes.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape").setValue(path);
    fill(shapes, [0.81, 0.98, 1], 86);
  }

  function sprite(name, star) {
    var item = project.items.addComp(name, 192, 192, 1, main.duration, main.frameRate);
    item.parentFolder = motion.parentFolder;
    var glow = shape(item, "Soft cyan halo");
    oval(glow, "Outer cyan", star ? [77, 62] : [48, 48], [0.13, 0.67, 1], star ? 74 : 65);
    oval(glow, "Inner blue-white", star ? [36, 29] : [24, 24], [0.46, 0.92, 1], 72);
    glow.property("ADBE Effect Parade").addProperty("ADBE Gaussian Blur 2").property(1).setValue(star ? 24 : 13);
    var core = shape(item, "White light");
    if (star) rays(core);
    oval(core, "Bright core", star ? [15, 13] : [15, 15], [0.95, 0.99, 1], 100);
    return item;
  }

  var star = sprite("08 - Sparkle | star", true);
  var dot = sprite("09 - Sparkle | light mote", false);

  function twinkle(layer, size, frequency, phase, floor) {
    var pulse = "var pulse = Math.pow(0.5 + 0.5*Math.cos(2*Math.PI*(time*" +
      frequency.toFixed(3) + "+" + phase.toFixed(3) + ")), 5);\n";
    property(layer, "Scale").expression =
      pulse + "var scale = " + size.toFixed(2) + "*(0.76+0.32*pulse); [scale, scale];";
    property(layer, "Opacity").expression =
      pulse + "value*(" + floor.toFixed(2) + "+(1-" + floor.toFixed(2) + ")*pulse);";
  }

  for (var i = 0; i < originalLayers.length; i += 1) {
    var layer = originalLayers[i];
    var glint = i % 4 === 0;
    var phase = (i * 0.618) % 1;
    var frequency = 1.2 + ((i * 7) % 13) * 0.096;
    layer.replaceSource(glint ? star : dot, false);
    layer.name = (glint ? "Star glint " : "Light mote ") + (i + 1);
    twinkle(layer, glint ? 62 + (i % 3) * 10 : 43 + (i % 7) * 5,
      frequency, phase, glint ? 0.10 : 0.42);

    var dust = layer.duplicate();
    dust.replaceSource(dot, false);
    dust.name = "Fine light mote " + (i + 1);
    dust.moveAfter(layer);
    var offsetX = ((i * 113) % 211) - 105;
    var offsetY = ((i * 71) % 137) - 68;
    property(dust, "Position").expression =
      "[value[0]+(" + offsetX + "), value[1]+(" + offsetY + ")];";
    twinkle(dust, 24 + (i % 7) * 2.5, frequency + 0.34, (phase + 0.43) % 1, 0.19);
  }

  motion.name = "05 - Flying sparkles";
  scatter.name = "Flying sparkles | front";
  scatter.blendingMode = BlendingMode.ADD;
  var markers = main.markerProperty;
  markers.setValueAtKey(markers.nearestKeyIndex(16 / main.frameRate), new MarkerValue("Portrait and flying sparkles"));
  preview.time = 28 / main.frameRate;
  preview.openInViewer();
  project.save();
}());
