// THE MAKER'S WALL - Keaten's own work, hung on the old barn boards on the left wall of the smithy.
//
// README
// Nothing here is invented: every slot stays veiled (a cloth over an empty frame, or a covered shape on
// a shelf) until you add a real piece. To add one:
//   1. put the file in  public/smithy/works/   (photos: .jpg / .png / .webp; models: .glb / .gltf)
//   2. add an entry to  pieces  below, in the order you want them hung (top row photos, bottom row models):
//
//      { kind: 'photo', src: 'smithy/works/bowie-2024.jpg' }
//      { kind: 'photo', src: 'smithy/works/skinner.jpg', title: 'Skinner, 1084 and walnut', aspect: 1.5 }
//      { kind: 'model', src: 'smithy/works/hatchet.glb', title: 'Hatchet', size: 0.45, yaw: 0.3 }
//
//   kind    'photo' | 'model'
//   src     path under public/ (no leading slash), or a full URL
//   title   optional; never shown in the world (no labels in Keatland), kept for you and for alt text
//   aspect  photos: width / height (default: read from the image)
//   size    models: the longest side in metres once placed (default 0.4)
//   yaw     models: turn on the shelf, radians (default 0)
//
// The wall makes at least minSlots slots (half frames, half shelves) and grows (up to 5 columns per
// row) when there are more pieces than that.
export const GALLERY = {
  minSlots: 6,
  pieces: [
    // { kind: 'photo', src: 'smithy/works/first-knife.jpg', title: 'First knife' },
  ],
};
