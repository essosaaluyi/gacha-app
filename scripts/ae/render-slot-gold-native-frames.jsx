// Open the saved gold text project, then run from File > Scripts > Run Script File.
(function () {
  var project = app.project;
  if (!project || !project.file) throw new Error("Open the saved gold text project first.");

  var title = null;
  for (var i = 1; i <= project.numItems; i += 1) {
    var item = project.item(i);
    if (item instanceof CompItem && item.name === "Gold Slot Text") {
      title = item;
      break;
    }
  }
  if (!title) throw new Error("The transparent Gold Slot Text composition is missing.");

  var output = new Folder(project.file.parent.fsName + "/render");
  if (!output.exists) throw new Error("Create a render folder beside the project before exporting.");
  var frameCount = Math.round(title.duration * title.frameRate);
  var frames = [];
  for (var frame = 0; frame < frameCount; frame += 1) {
    var number = ("0000" + frame).slice(-4);
    var file = new File(output.fsName + "/gold-" + number + ".png");
    if (file.exists) throw new Error("Choose an empty render folder path before exporting again.");
    frames.push(file);
  }
  for (var index = 0; index < frames.length; index += 1) {
    title.saveFrameToPng(index / title.frameRate, frames[index]);
  }
}());
