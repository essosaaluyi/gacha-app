// Run in a separate After Effects instance. The approved project is opened read-only in practice:
// all pass switches are discarded when the script closes it.
(function () {
  var root = File($.fileName).parent.parent.parent;
  var dir = new Folder(root.fsName + "/outputs/after-effects/unified-cut-in-v1");
  if (!dir.exists && !dir.create()) throw new Error("Cannot create the cut-in export directory.");
  var marker = new File(dir.fsName + "/status.txt");
  function status(message) {
    marker.encoding = "UTF-8";
    marker.open("w");
    marker.writeln(message);
    marker.close();
  }
  function composition(name) {
    for (var i = 1; i <= app.project.numItems; i++) {
      var item = app.project.item(i);
      if (item.name === name) return item;
    }
    throw new Error("Missing composition: " + name);
  }
  function property(layer, name) {
    return layer.property("ADBE Transform Group").property("ADBE " + name);
  }
  function round(value) {
    return Math.round(value * 1000) / 1000;
  }
  function pair(value) {
    return [round(value[0]), round(value[1])];
  }
  function queuePass(master, name) {
    var wrapper = app.project.items.addComp(name, 576, 324, 1, master.duration, master.frameRate);
    property(wrapper.layers.add(master), "Scale").setValue([30, 30]);
    var output = app.project.renderQueue.items.add(wrapper).outputModule(1);
    var template = null;
    for (var i = 0; i < output.templates.length; i++) {
      if (output.templates[i].indexOf("TIFF") === 0) template = output.templates[i];
    }
    if (!template) throw new Error("The TIFF alpha sequence template is required.");
    output.applyTemplate(template);
    output.file = new File(dir.fsName + "/" + name + "-[###].tif");
  }

  app.beginSuppressDialogs();
  try {
    status("opening");
    app.open(new File(root.fsName + "/outputs/after-effects/bucha-cutin-v1/bucha-style-cutin-v1.aep"));
    var master = composition("01 - CUT-IN | transparent master");
    var plate = composition("02 - Blue speed lines and portrait");
    var hero = plate.layer("Mami | impact and drift");
    var field = master.layer("Blue plate and Mami");
    var matte = master.layer("APERTURE | animated alpha matte");
    var impact = master.layer("Impact motion");
    var coins = master.layer("Spinning coins | front");
    // The approved render clamps the aperture layer to these exact frames.
    field.inPoint = 4 / master.frameRate;
    field.outPoint = 63 / master.frameRate;
    var outline = matte.property("ADBE Root Vectors Group").property("Aperture")
      .property("ADBE Vectors Group").property("Outline").property("ADBE Vector Shape");
    var frames = Math.round(master.duration * master.frameRate);
    var poses = [];
    for (var frame = 0; frame < frames; frame++) {
      var seconds = frame / master.frameRate;
      var offset = pair(property(impact, "Position").valueAtTime(seconds, true));
      var points = outline.valueAtTime(seconds, true).vertices;
      var values = pair(property(hero, "Position").valueAtTime(seconds, true)).concat([
        round(property(hero, "Scale").valueAtTime(seconds, true)[0] / 100), offset[0], offset[1]
      ]);
      for (var point = 0; point < points.length; point++) values = values.concat(pair(points[point]));
      poses.push("[" + values.join(",") + "]");
    }
    var metadata = new File(dir.fsName + "/motion.json");
    metadata.encoding = "UTF-8";
    metadata.open("w");
    metadata.write('{"firstPortraitFrame":' + Math.round(field.inPoint * master.frameRate)
      + ',"lastPortraitFrame":' + (Math.round(field.outPoint * master.frameRate) - 1)
      + ',"rotation":' + property(hero, "Rotate Z").value
      + ',"poses":[\n' + poses.join(",\n") + '\n]}\n');
    metadata.close();

    plate.layer("Mami | impact and drift").enabled = false;
    plate.layer("Mami | cyan edge bounce").enabled = false;
    plate.layer("Mami | reflected rail light").enabled = false;
    var upper = [];
    for (var layer = 1; layer <= master.numLayers; layer++) {
      var item = master.layer(layer);
      if (layer !== field.index && layer !== matte.index && layer !== impact.index &&
          layer !== coins.index && item.enabled) {
        upper.push(layer);
      }
    }
    var lightPass = master.duplicate();
    lightPass.layer(field.index).enabled = false;
    lightPass.layer(coins.index).enabled = false;
    var coinPass = master.duplicate();
    coinPass.layer(field.index).enabled = false;
    for (var i = 0; i < upper.length; i++) {
      master.layer(upper[i]).enabled = false;
      coinPass.layer(upper[i]).enabled = false;
    }
    coins.enabled = false;
    for (var i = 1; i <= app.project.renderQueue.numItems; i++) {
      var item = app.project.renderQueue.item(i);
      if (item.status === RQItemStatus.QUEUED) item.render = false;
    }
    queuePass(master, "plate");
    queuePass(lightPass, "light");
    queuePass(coinPass, "coins");
    var project = new File(dir.fsName + "/passes.aep");
    if (project.exists) throw new Error("Move the existing passes.aep before regenerating.");
    app.project.save(project);
    app.project.close(CloseOptions.DO_NOT_SAVE_CHANGES);
    status("ready to render");
  } catch (error) {
    status("error: " + error.toString() + " at line " + error.line);
  } finally {
    app.endSuppressDialogs(false);
  }
}());
