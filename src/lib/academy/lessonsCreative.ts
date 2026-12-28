/**
 * KaiAcademy 2.0, Milestone 4: the creative and advanced courses.
 *
 * Vector design, paths, colour and gradients, lighting, illustration, typography,
 * artwork export, logo variants, applying a brand, and the advanced document and PDF
 * workflows. Every control a step names is listed in `ui` and found in the running
 * app by the browser tests, so a renamed or removed control fails a test instead of
 * leaving a wrong instruction. Only effects, tools and export formats that KaiStudio
 * has today are taught. Example data is fictional ("Sample Ltd", "Bright Spark
 * Electrical").
 */
import type { Lesson } from './courses';

const CHECKED = { version: '1.0.0', date: '2026-12-28' };
const FIRST = [{ version: 1, date: '2026-12-28', note: 'First version.' }];

type Draft = Omit<Lesson, 'version' | 'checkedOn' | 'revisions' | 'kind' | 'needs' | 'prerequisites'> & Partial<Pick<Lesson, 'needs' | 'prerequisites' | 'kind'>>;
const lesson = (d: Draft): Lesson => ({ version: 1, kind: 'lesson', needs: [], prerequisites: [], checkedOn: CHECKED, revisions: FIRST, ...d });

const OPEN_STUDIO = { text: 'On the dashboard side panel, select Brand Studio, then KaiStudio.' };
const NEW_DESIGN = { text: 'To practise without changing your own designs, open New design… at the top and choose a size, such as one under Social media.' };

export const CREATIVE_LESSONS: Lesson[] = [
  // ── Course 1: Vector design fundamentals ───────────────────────────────
  lesson({
    id: 'ks-vector-basics', title: 'Vector artwork, artboards and the drawing tools', courseId: 'kaistudio', level: 3, featureIds: ['kaistudio'], minutes: 8,
    objective: 'Understand the difference between vector and pixel artwork, and draw the basic shapes on an artboard.',
    explanation: 'A photo is made of pixels and goes blurry when enlarged. KaiStudio draws vectors: shapes described by their outline, redrawn sharply at any size. An artboard is the page you design on; its size is set when you choose New design. Positions are measured from the artboard’s top-left corner: X across, Y down.',
    steps: [
      OPEN_STUDIO, NEW_DESIGN,
      { text: 'In the tools down the side, select Rectangle (R), then drag on the artboard to draw one. It stays selected.' },
      { text: 'Draw with Ellipse (O), Polygon (P), Star (S) and Line (L) in the same way. Select (V) goes back to selecting and moving.' },
      { text: 'With a shape selected, type exact numbers in X, Y, W (width) and H (height) under Properties for precise construction.' },
      { text: 'Select Fit the artboard (Ctrl+0) to see the whole artboard again.', mac: 'Select Fit the artboard (Cmd+0) to see the whole artboard again.' },
    ],
    example: 'A 1080 × 1080 social media post for “Sample Ltd” built from a circle, a square and a line, each placed by typing X and Y.',
    exercise: 'Construct an original geometric icon from a circle, two rectangles and a line. Place each one by typing its X, Y, W and H so it is centred on the artboard.',
    expected: 'Four shapes in the Layers list, lined up exactly, staying sharp when you zoom in.',
    mistakes: ['Dragging shapes by eye when they need to line up: type X and Y, or use the Alignment buttons.', 'Drawing on top of your own real design: start a New design to practise.'],
    troubleshooting: ['If X, Y, W and H are not shown, select a shape first: Properties shows the settings for what is selected.', 'If a tool seems to do nothing, check the Tools column is not collapsed (« at the bottom shows all tools).'],
    shortcuts: ['R (Rectangle)', 'O (Ellipse)', 'P (Polygon)', 'S (Star)', 'L (Line)', 'V (Select)', 'Ctrl+0 (Fit the artboard)'],
    check: [
      { question: 'Why is a vector logo better than a photo of the logo for a van sign?', options: ['It stays sharp at any size', 'It has more colours', 'It is a smaller photo'], answer: 0, why: 'Vectors are outlines, redrawn at the new size; pixels are stretched.' },
      { question: 'Where is Y = 0 on an artboard?', options: ['The top edge', 'The bottom edge', 'The centre'], answer: 0, why: 'Positions are measured from the top-left corner; Y grows downwards.' },
    ],
    next: ['ks-fill-stroke', 'ks-arrange'],
    ui: [{ at: 'dashboard', button: 'Brand Studio' }, { at: 'studio', label: 'New design' }, { at: 'studio', button: 'Rectangle' }, { at: 'studio', button: 'Ellipse' }, { at: 'studio', button: 'Polygon' }, { at: 'studio', button: 'Star' }, { at: 'studio', button: 'Line' }, { at: 'studio', label: 'X', selected: true }, { at: 'studio', label: 'W', selected: true }, { at: 'studio', title: 'Fit the artboard (Ctrl+0)' }],
  }),
  lesson({
    id: 'ks-fill-stroke', title: 'Fill, stroke, outlines and rounded corners', courseId: 'kaistudio', level: 3, featureIds: ['kaistudio-style', 'kaistudio'], minutes: 6,
    objective: 'Colour the inside and the outline of a shape, change the outline’s thickness and style, and round its corners.',
    explanation: 'Every shape has a fill (the inside) and a stroke (the outline). Either can be a colour, a gradient or nothing. The stroke has a width and an optional dash pattern.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select a shape. Under Properties, Fill paint shows Solid, Linear, Radial, Conic and Colour field. Keep Solid and pick a colour.' },
      { text: 'Under Stroke paint, pick a colour for the outline, then set Stroke width.' },
      { text: 'Under Dashes, choose a dashed or dotted outline. Caps and Corners set how line ends and corners look.' },
      { text: 'For a rectangle, set Corner radius to round its corners.' },
    ],
    example: 'A rounded “Sample Ltd” button: dark blue fill, 2 pt white outline, corner radius 12.',
    exercise: 'Make three versions of the same badge: filled with no outline, outline only with no fill, and both.',
    expected: 'Three badges that differ only in fill and stroke.',
    mistakes: ['A stroke with width 0 does not show, whatever its colour.'],
    troubleshooting: ['If Corner radius is missing, the selected shape is not a rectangle.'],
    shortcuts: [],
    check: [{ question: 'What is the stroke of a shape?', options: ['Its outline', 'Its inside colour', 'Its shadow'], answer: 0, why: 'Fill is the inside; stroke is the outline.' }],
    next: ['ks-gradients'],
    ui: [{ at: 'studio', label: 'Fill type', selected: true }, { at: 'studio', label: 'Stroke type', selected: true }, { at: 'studio', label: 'Stroke width', selected: true }, { at: 'studio', label: 'Corner radius', selected: true }],
  }),
  lesson({
    id: 'ks-arrange', title: 'Rotate, scale, align, distribute and group', courseId: 'kaistudio', level: 3, featureIds: ['kaistudio'], minutes: 7,
    objective: 'Transform shapes precisely, line them up, space them evenly and keep parts together in groups and layers.',
    explanation: 'Alignment lines selected shapes up by their edges or centres; distribution spaces three or more shapes evenly. A group moves and scales as one object; the Layers list shows everything in the design from front to back.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select a shape and type an angle in Rotation, or new W and H to scale it.' },
      { text: 'Select several shapes (Shift+click), then use Align left, Align centre, Align top and the others under Alignment.' },
      { text: 'With three or more selected, use Distribute horizontally or Distribute vertically.' },
      { text: 'Select Group (Ctrl+G) to keep them together; Ungroup (Ctrl+Shift+G) separates them again.', mac: 'Select Group (Cmd+G) to keep them together; Ungroup (Cmd+Shift+G) separates them again.' },
      { text: 'Open Layers to see the order, and use Bring to front or Send to back to change it.' },
    ],
    example: 'Four equally spaced, top-aligned service icons for a fictional website banner.',
    exercise: 'Make five circles, align their centres and distribute them evenly, then group them and rotate the group by 15°.',
    expected: 'One group in the Layers list containing five evenly spaced circles.',
    mistakes: ['Distributing only two shapes: distribution needs three or more.'],
    troubleshooting: ['If the Alignment buttons are greyed out, select two or more shapes.'],
    shortcuts: ['Ctrl+G (Group)', 'Ctrl+Shift+G (Ungroup)', 'Ctrl+] (Bring forward)', 'Ctrl+[ (Send backward)'],
    check: [{ question: 'How many shapes does Distribute need?', options: ['Three or more', 'One', 'Exactly two'], answer: 0, why: 'It evens out the gaps between shapes, so it needs at least two gaps.' }],
    next: ['ks-pen'],
    ui: [{ at: 'studio', label: 'Rotation', selected: true }, { at: 'studio', label: 'Align left' }, { at: 'studio', label: 'Distribute horizontally' }, { at: 'studio', title: 'Group (Ctrl+G)' }, { at: 'studio', tab: 'Layers' }],
  }),

  // ── Course 2: Advanced paths and Bézier curves ─────────────────────────
  lesson({
    id: 'ks-pen', title: 'Draw with the Pen: anchors, curves and closed paths', courseId: 'kaistudio', level: 4, featureIds: ['kaistudio'], minutes: 9,
    objective: 'Draw your own shapes point by point, turn corners into smooth curves, and edit a path’s points afterwards.',
    explanation: 'A path is a line through anchor points. Between two points the segment is straight, unless a point has curve handles, which bend it. A corner point has no handles; a smooth point has handles. A closed path ends where it began and can be filled.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select Pen (Bézier path) (N). Click on the artboard to place each point.' },
      { text: 'Click the first point again to close the path, or press Enter to finish an open line. Backspace removes the last point while drawing.' },
      { text: 'Double-click the path to edit its points. Under Path points, select a point and choose Give the point curve handles to make it smooth, or Remove the point’s handles to make it a corner.' },
      { text: 'Drag the handles to bend the curve, and use Add a point halfway to the next one where you need more detail.' },
    ],
    example: 'A leaf drawn from four points: two corners at the tips and two smooth points along the sides.',
    exercise: 'Draw an original botanical illustration or an animal silhouette from closed Pen paths, with at least three smooth points.',
    expected: 'A filled, closed shape whose curves change when you drag the handles.',
    mistakes: ['Leaving a path open when it should be filled: close it on the first point.', 'Using many points for a gentle curve: two smooth points with handles give a cleaner shape.'],
    troubleshooting: ['If Path points is not shown, double-click the path to edit its points.', 'If Esc ended the path too soon, select Undo and carry on.'],
    shortcuts: ['N (Pen)'],
    check: [
      { question: 'What makes a segment curve?', options: ['Curve handles on its points', 'A thicker stroke', 'More colours'], answer: 0, why: 'Handles pull the segment into a curve; without them it is straight.' },
      { question: 'Which path can be filled with colour?', options: ['A closed path', 'Only a straight line'], answer: 0, why: 'A closed path has an inside to fill.' },
    ],
    next: ['ks-combine-cut'],
    ui: [{ at: 'studio', button: 'Pen (Bézier path)' }],
  }),
  lesson({
    id: 'ks-combine-cut', title: 'Cut, subtract and overlap shapes to make silhouettes', courseId: 'kaistudio', level: 4, featureIds: ['vector-combine', 'kaistudio'], minutes: 6,
    objective: 'Use the four ways of combining shapes to cut holes, keep overlaps and build complex forms from simple ones.',
    explanation: 'Unite joins shapes into one. Subtract front cuts the front shape out of the one behind. Intersect keeps only where they overlap. Exclude overlap keeps everything except the overlap. The result is a new editable path.',
    steps: [
      OPEN_STUDIO,
      { text: 'Draw a large circle and a smaller circle overlapping its edge.' },
      { text: 'Select both, then under Combine shapes choose Subtract front: the small circle cuts a bite out of the large one.' },
      { text: 'Undo, then try Intersect and Exclude overlap to compare.' },
    ],
    example: 'A crescent moon from two circles with Subtract front.',
    exercise: 'Build a silhouette of a house with a cut-out door and window using Unite and Subtract front.',
    expected: 'One shape in the Layers list, with holes where the door and window are.',
    mistakes: ['Putting the cutting shape behind: Subtract front cuts with the shape in front.'],
    troubleshooting: ['If the result is not what you expected, Undo, change which shape is in front (Bring to front), and try again.'],
    shortcuts: ['Ctrl+Z (Undo)'],
    check: [{ question: 'Which keeps only the overlapping part?', options: ['Intersect', 'Unite', 'Subtract front'], answer: 0, why: 'Intersect keeps what both shapes share.' }],
    next: ['ks-colour'],
    ui: [{ at: 'studio', group: 'Combine shapes', selected: 'two' }],
  }),

  // ── Course 3: Colour, gradients and lighting ───────────────────────────
  lesson({
    id: 'ks-colour', title: 'Colour harmony, palettes and readable contrast', courseId: 'kaistudio', level: 3, featureIds: ['kaistudio-style'], minutes: 7,
    objective: 'Choose colours that go together and check text stays readable on its background.',
    explanation: 'Complementary colours sit opposite each other on the colour wheel and contrast strongly; analogous colours sit side by side and feel calm. Contrast is how different text is from its background: WCAG asks for at least 4.5:1 for normal text.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select a shape and open its colour (the swatch under Fill paint). Pick a base colour.' },
      { text: 'Under Colour harmony, choose Complementary, Analogous, Triadic, Split complementary or Tetradic. Click one of the suggested colours to use it.' },
      { text: 'Your brand colours are shown under Brand Kit, and colours already in the design under In this design.' },
      { text: 'For text, read the contrast figure under the picker, or select Balance & contrast at the top for every text item in the design.' },
    ],
    example: 'A navy and orange complementary palette for a fictional electrical company, with white text measured at 8:1 on navy.',
    exercise: 'Make one analogous and one complementary palette from the same base colour and compare how each feels.',
    expected: 'Two sets of shapes coloured from each harmony, and every text item at 4.5:1 or more.',
    mistakes: ['Grey text on a mid-grey background: it may look fine on your screen and be unreadable when printed.'],
    troubleshooting: ['If no contrast figure is shown, the item has no background colour behind it to compare.'],
    shortcuts: [],
    check: [{ question: 'What contrast does WCAG ask for normal text?', options: ['At least 4.5:1', 'At least 1.5:1', 'Any'], answer: 0, why: '4.5:1 is the WCAG AA level for normal-size text.' }],
    next: ['ks-gradients'],
    ui: [{ at: 'studio', title: 'Colour picker, palettes and harmonies', selected: true }],
  }),
  lesson({
    id: 'ks-gradients', title: 'Gradients, colour stops and transparency', courseId: 'kaistudio', level: 4, featureIds: ['kaistudio-style'], minutes: 9,
    objective: 'Fill shapes with linear and radial gradients, add and move colour stops, and fade colours to transparent.',
    explanation: 'A gradient blends between colour stops. Linear runs in a straight line at an angle; Radial spreads out from a centre; Conic sweeps round a centre. Each stop has a position, a colour and an opacity, so a gradient can fade to nothing.',
    steps: [
      OPEN_STUDIO, NEW_DESIGN,
      { text: 'Select Rectangle and drag on the artboard to draw one. Under Fill paint, choose Linear.' },
      { text: 'Click the gradient bar to add a stop. Select a stop to change its colour, Stop position and Stop opacity.' },
      { text: 'Set Angle to turn the gradient. Drag the handles on the canvas to place it on the shape.' },
      { text: 'Choose Radial, then set Centre X, Centre Y and Scale. Reverse flips the stops; Delete stop removes the selected one.' },
      { text: 'For a glow, give the last stop a Stop opacity of 0% so it fades into what is behind.' },
    ],
    example: 'A sunset sky: a linear gradient at 90° from deep purple at the top through orange to yellow at the horizon.',
    exercise: 'Create a desert landscape: a sunset sky, a radial sun that fades to transparent, and three layers of terrain, each with its own linear gradient, kept as separate, editable shapes.',
    expected: 'A sky, a sun and three terrain shapes, each still editable on its own in the Layers list.',
    mistakes: ['Putting every colour on one shape: keep the sky, sun and land as separate shapes so you can adjust each.', 'Two stops at the same position make a hard edge, not a blend.'],
    troubleshooting: ['If the gradient bar is not shown, choose Linear, Radial or Conic first.', 'If the gradient seems to have vanished, check no stop has Stop opacity at 0% by mistake.'],
    shortcuts: [],
    check: [
      { question: 'Which gradient spreads out from a centre?', options: ['Radial', 'Linear'], answer: 0, why: 'Radial blends outwards from its centre point.' },
      { question: 'How do you fade a gradient to nothing?', options: ['Set the last stop’s opacity to 0%', 'Delete the shape'], answer: 0, why: 'Each stop has its own opacity.' },
    ],
    next: ['ks-lighting'],
    ui: [{ at: 'studio', label: 'Fill type', selected: true }, { at: 'studio', radio: 'Linear', selected: true }, { at: 'studio', radio: 'Radial', selected: true }, { at: 'studio', radio: 'Conic', selected: true }],
  }),
  lesson({
    id: 'ks-lighting', title: 'Lighting, shadows, glows and metallic surfaces', courseId: 'kaistudio', level: 4, featureIds: ['kaistudio-style'], minutes: 8,
    objective: 'Add depth with shadows and glows, and suggest metal, glass and atmospheric light with effects and blend modes.',
    explanation: 'Effects sit on top of a shape and can be switched off at any time without changing the shape. Layered lighting means several soft shapes and effects working together rather than one heavy effect.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select a shape. Under Effects, choose Add effect, then Drop shadow. Set its colour, opacity, blur and offset.' },
      { text: 'Add Outer glow for light around a shape, or Inner glow and Inner shadow for depth inside it.' },
      { text: 'For a metal look, try Metallic or Bevel; for glass, Glass; for a soft wash of light, Ambient light; for a reflection on a floor, Reflection.' },
      { text: 'Under Properties, set Blend mode, such as Screen or Multiply, to let a light shape brighten or darken what is behind it.' },
    ],
    example: 'Dimensional lettering: text with Bevel, a soft Drop shadow below and an Outer glow behind, for a fictional shop sign.',
    exercise: 'Light the desert landscape from your gradient exercise: a glow around the sun, a soft ambient wash over the sky, and shadows under the nearest terrain, each a separate effect you can switch off.',
    expected: 'The same landscape with depth, and each effect listed under Effects so it can be turned off or changed.',
    mistakes: ['Very dark, sharp shadows look pasted on: use more blur and lower opacity.', 'Stacking many effects on one shape slows the canvas: spread lighting over separate shapes.'],
    troubleshooting: ['If an effect is not visible, check it is switched on and its opacity is above 0.'],
    shortcuts: [],
    check: [{ question: 'Which blend mode brightens what is behind a light shape?', options: ['Screen', 'Multiply'], answer: 0, why: 'Screen lightens; Multiply darkens.' }],
    next: ['ks-illustration'],
    ui: [{ at: 'studio', label: 'Add effect', selected: true }, { at: 'studio', label: 'Blend mode', selected: true }],
  }),

  // ── Course 4: Professional illustration ────────────────────────────────
  lesson({
    id: 'ks-illustration', title: 'Plan and build a layered illustration', courseId: 'kaistudio', level: 4, featureIds: ['kaistudio', 'kaistudio-style'], minutes: 12,
    objective: 'Compose an original scene with a focal point, background and foreground layers, depth and consistent light.',
    explanation: 'Good illustrations are planned: one focal point, a background, middle ground and foreground, and light coming from one direction. Things further away are smaller, paler and less detailed. Naming layers and grouping parts keeps a big scene editable.',
    steps: [
      OPEN_STUDIO,
      { text: 'To study a finished example, open New design… and choose Beyond the Crimson Horizon (illustration) under Examples. Open Layers to see how it is built from named groups.' },
      { text: 'Start your own New design. Sketch the big shapes first: sky, far mountains, near ground.' },
      { text: 'Rename each layer as you go (double-click its name in Layers) and Group the parts of each object.' },
      { text: 'To work on one group without touching the rest, open its options in Layers and choose Isolate (edit on its own).' },
      { text: 'Add light last, from one direction, with gradients and effects.' },
    ],
    example: 'The built-in example “Beyond the Crimson Horizon”: a spacecraft as the focal point against layered red mountains.',
    exercise: 'Build an original retro-futuristic scene with a spacecraft, plants, mountains and glowing atmosphere. Name every layer and keep each object as its own group.',
    expected: 'A finished scene where every object can be selected, moved and recoloured on its own from the Layers list.',
    mistakes: ['Drawing everything as one layer: you cannot move the spacecraft later.', 'Light from two directions makes a scene look flat and confused.'],
    troubleshooting: ['If the canvas becomes slow, hide finished groups while you work with the Hide button beside each one in Layers.'],
    shortcuts: ['Ctrl+G (Group)'],
    check: [{ question: 'How do you make mountains look far away?', options: ['Smaller, paler and less detailed', 'Brighter and more detailed'], answer: 0, why: 'That is how distance looks through air.' }],
    next: ['ks-typography', 'ks-export-prep'],
    ui: [{ at: 'studio', tab: 'Layers' }, { at: 'studio', label: 'Search layers' }],
  }),

  // ── Course 7: Typography and layout (KaiStudio) ────────────────────────
  lesson({
    id: 'ks-typography', title: 'Typography: fonts, hierarchy, spacing and alignment', courseId: 'kaistudio', level: 3, featureIds: ['kaistudio'], minutes: 8,
    objective: 'Choose and pair fonts, set a clear hierarchy, and adjust letter spacing and line height for readability.',
    explanation: 'Hierarchy tells the reader what to read first: one big heading, a smaller subheading, then body text. Two fonts are usually enough: one for headings, one for text. Letter spacing (tracking) loosens or tightens a whole line; line height sets the gap between lines. White space is part of the design.',
    steps: [
      OPEN_STUDIO,
      { text: 'Select Text (T) and click on the artboard, then type.' },
      { text: 'With the text selected, choose its font and size under Properties.' },
      { text: 'Set Letter spacing (in points) and Line height. Headings in capitals often look better with a little extra letter spacing.' },
      { text: 'Use Brand text styles to apply your brand’s heading and body styles in one click.' },
      { text: 'Line text up with the Alignment buttons so edges share one line.' },
    ],
    example: 'A one-page flyer for a fictional renovation company: a 48 pt heading, a 20 pt subheading and 11 pt body text with line height 1.4.',
    exercise: 'Redesign an overcrowded fictional promotional flyer into a clear one-page layout: one heading, three short sections, generous white space and no more than two fonts.',
    expected: 'A flyer where a stranger can tell in two seconds what it is about and who to call.',
    mistakes: ['Using five fonts on one page.', 'Line height under 1.2 for body text makes it hard to read.'],
    troubleshooting: ['If Letter spacing is not shown, select a text item rather than a shape.'],
    shortcuts: ['T (Text)'],
    check: [{ question: 'What does line height change?', options: ['The gap between lines', 'The size of the letters', 'The font'], answer: 0, why: 'It sets the distance from one line to the next.' }],
    next: ['ks-export-prep'],
    ui: [{ at: 'studio', button: 'Text' }],
  }),

  // ── Course 8: Artwork production and export ────────────────────────────
  lesson({
    id: 'ks-export-prep', title: 'Prepare artwork for the web, documents and print', courseId: 'kaistudio', level: 4, featureIds: ['kaistudio-export', 'print-production'], minutes: 8,
    objective: 'Choose the right format, size and background for each use, and check print artwork before sending it.',
    explanation: 'PNG and WebP suit websites and documents, and can have a transparent background. JPEG suits photos. SVG and PDF keep vectors, for printers and sign makers. Print artwork also needs bleed (colour past the trim) and a safe margin (text kept away from the edge).',
    steps: [
      OPEN_STUDIO,
      { text: 'Select Export…. Tick the formats you need: PNG, JPEG, WebP, SVG (vector) or PDF (vector).' },
      { text: 'For PNG, JPEG and WebP, choose a Size (1× to 4×), or Custom width… and then Width in pixels. With PNG or WebP ticked, tick Transparent background for a logo or graphic to place on other colours.' },
      { text: 'Choose whether to export the whole design or the selection, then select Export.' },
      { text: 'For print, click an empty part of the canvas and set Bleed and Safe margin in the artboard’s Properties. Then select Print production… and read Preflight for anything that will not print well.' },
    ],
    example: 'One illustration saved three ways: a 1600 px PNG for a website, a transparent PNG for a KaiWriter document, and a PDF for the printer.',
    exercise: 'Prepare your illustration for web use, for inserting in a KaiWriter document and as a high-quality vector export.',
    expected: 'Three files in your downloads that open correctly, with the transparent one showing no white box behind it.',
    mistakes: ['Sending a small PNG to a printer: send PDF (vector).', 'Transparent JPEG: JPEG cannot be transparent; use PNG or WebP.'],
    troubleshooting: ['If the export is blank, check Export is set to the whole design, not an empty selection.', 'If Preflight warns about low-resolution pictures, replace them with larger ones before printing.'],
    shortcuts: [],
    check: [{ question: 'Which format can have a transparent background?', options: ['PNG', 'JPEG'], answer: 0, why: 'JPEG has no transparency; PNG and WebP do.' }],
    next: ['logo-variants'],
    ui: [{ at: 'studio', button: 'Export…' }, { at: 'studio', dialogLabel: 'Size' }, { at: 'studio', dialogLabel: 'Transparent background' }, { at: 'studio', dialogLabel: 'PDF (vector)' }, { at: 'studio', dialogLabel: 'SVG (vector)' }, { at: 'studio', button: 'Print production…' }],
  }),

  // ── Course 5: Advanced logo design ─────────────────────────────────────
  lesson({
    id: 'logo-variants', title: 'Logo variants: transparent, vector, one-colour and icon-only', courseId: 'logo-studio', level: 4, featureIds: ['logo-studio', 'kaistudio'], minutes: 10,
    objective: 'Turn one logo into the versions a business needs and save each in the right format.',
    explanation: 'A business needs its logo in several forms: a full version, an icon on its own for small spaces, a one-colour version for stamps and engraving, and each with a transparent background. Check the logo is still readable when it is very small.',
    steps: [
      { text: 'On the dashboard side panel, select Brand Studio, then Logo designer.' },
      { text: 'Choose a Layout (the symbol beside or above the name), a Symbol and a Typeface.' },
      { text: 'Tick Transparent background, then Export PNG · 3000 px for documents and websites, and Export SVG for printers.' },
      { text: 'For more versions, select Open in KaiStudio. There, delete the name to keep an icon-only version, or set every shape’s Fill to one colour for a one-colour version, and export each.' },
      { text: 'Look at the icon at a small size (zoom out) to check it can still be recognised.' },
    ],
    example: 'A fictional business, “Bright Spark Electrical”: a lightning-bolt symbol beside the name, an icon-only bolt, and a black one-colour version.',
    exercise: 'Create an original logo for a fictional electrical or renovation business, with horizontal, stacked, one-colour and icon-only versions.',
    expected: 'Four logo files, each with a transparent background, and the icon recognisable at the size of a phone app icon.',
    mistakes: ['Using a copy of a famous brand’s logo: always design your own.', 'Fine detail that disappears when the logo is small.'],
    troubleshooting: ['If a white box shows behind the logo in a document, export again with Transparent background ticked.'],
    shortcuts: [],
    check: [{ question: 'Which version suits a rubber stamp?', options: ['A one-colour version', 'A full-colour gradient version'], answer: 0, why: 'Stamps and engraving print a single colour.' }],
    next: ['brand-apply'],
    ui: [{ at: 'dashboard', button: 'Brand Studio' }, { at: 'logo', button: 'Export SVG' }, { at: 'logo', button: 'Open in KaiStudio' }, { at: 'logo', label: 'Transparent background' }],
  }),

  // ── Course 6: Brand identity ───────────────────────────────────────────
  lesson({
    id: 'brand-apply', title: 'Apply your brand to designs and presentations', courseId: 'brand-kit', level: 4, featureIds: ['brand-profiles', 'kaipresent'], minutes: 8,
    objective: 'Use one brand profile everywhere: in KaiStudio designs, letters and presentations.',
    explanation: 'A brand profile keeps your logo, colours, fonts and contact details in one place. KaiStudio, document branding and KaiPresent all read from it, so changing the profile keeps everything consistent.',
    steps: [
      { text: 'On the dashboard side panel, select Brand Studio. In Brand profiles, choose your profile.' },
      { text: 'Select Design with this brand to start a KaiStudio design with your colours and fonts ready under Brand Kit.' },
      { text: 'In KaiPresent, open a presentation and click an empty part of the slide. In the slide settings on the right, under Brand, choose your profile and select Apply the brand to all slides.' },
      { text: 'For letters and proposals, use the Layout tab ▸ Document branding (see “Brand a letter or document from your profile”).' },
    ],
    example: 'A fictional company’s proposal and presentation sharing the same logo, navy and orange colours and heading font.',
    exercise: 'Create a complete brand package for a fictional business, then apply it to a KaiWriter proposal and a KaiPresent presentation.',
    expected: 'A proposal and a presentation that look like they come from the same company.',
    mistakes: ['Changing colours by hand on each slide: change the brand profile and apply it again.'],
    troubleshooting: ['If Design with this brand is missing, choose a profile first.'],
    shortcuts: [],
    check: [{ question: 'Where do you change a colour used by every branded item?', options: ['In the brand profile', 'On each slide'], answer: 0, why: 'Everything reads from the profile.' }],
    next: ['brand-document'],
    ui: [{ at: 'dashboard', button: 'Brand Studio' }, { at: 'present', region: 'Brand' }],
  }),

  // ── Advanced PDF Studio ────────────────────────────────────────────────
  lesson({
    id: 'pdf-combine-split', title: 'Combine PDFs and split out pages', courseId: 'reading', level: 3, featureIds: ['pdf-organise'], minutes: 5,
    objective: 'Join several PDFs into one, and save chosen pages as a separate PDF, without changing the originals.',
    explanation: 'Organise pages works on a copy: your original file is never changed. Add pages from a PDF joins another file’s pages on the end; Save selected pages saves only the pages you pick.',
    steps: [
      { text: 'Open a PDF in KaiWriter, then select Organise pages….' },
      { text: 'Select Add pages from a PDF… and choose a second file. Its pages are added at the end. Use Move earlier and Move later to put them in order.' },
      { text: 'Select Save as new PDF to save the combined file.' },
      { text: 'To split, select the pages you want and choose Save selected pages.' },
    ],
    example: 'A fictional job pack: a quotation PDF and a certificate PDF combined into one file for the customer.',
    exercise: 'Combine two PDFs into one, then split the first page out into its own file.',
    expected: 'Two new PDFs in your downloads; the original files unchanged.',
    mistakes: ['Expecting the original file to change: KaiWriter saves a new file.'],
    troubleshooting: ['If a PDF will not open, it may be password-protected: open it in the app that made it and save it without a password.'],
    shortcuts: [],
    check: [{ question: 'Does Organise pages change your original PDF?', options: ['No, it saves a new file', 'Yes'], answer: 0, why: 'It always works on a copy.' }],
    next: ['pdf-smaller'],
  }),
];
