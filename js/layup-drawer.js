'use strict';

function LayupDrawer() {
    /**
     * Canvas element
     */
    this.canvas = null;
    this.ctx = null;
    this.images = {
        '0': new Image(),
        '90': new Image()
    };
    this.imagesLoaded = 0;
    this.pendingLayup = null;

    // Isometric math constants
    this.COS30 = Math.cos(Math.PI / 6);
    this.SIN30 = Math.sin(Math.PI / 6);
    this.SCALE = 115; // pixels per meter
}

LayupDrawer.prototype = {
    /**
     * Configure the canvas
     *
     * @param {HTMLCanvasElement} canvas  Canvas element
     */
    init : function (canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');

        var self = this;
        var onLoad = function () {
            self.imagesLoaded++;
            if (self.imagesLoaded === 2 && self.pendingLayup) {
                self._render(self.pendingLayup);
            }
        };

        this.images['0'].onload = onLoad;
        this.images['90'].onload = onLoad;

        this.images['0'].src = 'images/paralel-grain-0.jpg';
        this.images['90'].src = 'images/perpendicular-grain-90.jpg';
    },

    /**
     * Draw a layup configuration on the canvas
     *
     * @param {Object} layup Layup object structure
     * @param {Number} length Layup length in mm
     */
    drawLayup : function (layup, length) {
        if (this.imagesLoaded < 2) {
            this.pendingLayup = layup;
            return;
        }
        this._render(layup);
    },

    // ---------------------------------------------------------------
    // Isometric projection: 3D (x, y, z) → 2D screen (px, py)
    //   +X : right-up on screen  (along the right arm)
    //   +Z : left-up on screen   (along the left arm / depth)
    //   +Y : straight up         (height / thickness)
    // ---------------------------------------------------------------
    _project : function (x, y, z) {
        var cx = 340;
        var cy = 540;
        var S = this.SCALE;
        return {
            x: cx + (x - z) * this.COS30 * S,
            y: cy - y * S - (x + z) * this.SIN30 * S
        };
    },

    // ---------------------------------------------------------------
    // Main render entry
    // ---------------------------------------------------------------
    _render : function (layup) {
        var ctx = this.ctx;
        var W = this.canvas.width;
        var H = this.canvas.height;

        // Black background
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, W, H);

        // RGB reference axes (drawn behind everything)
        this._drawAxes();

        // -------------------------------------------------------
        // L-Joint geometry — Painter's Algorithm (back → front)
        //
        // Bottom layer (90° perpendicular grain):
        //   Left arm:  x=0..0.5,  z=0..2.0,  y=0..0.2
        //   Right arm: x=0.5..3.42, z=0..0.5, y=0..0.2
        //
        // Top layer (0° parallel grain):
        //   Left arm:  x=0..0.4,  z=0..2.0,  y=0.2..0.4
        //   Right arm: x=0.42..3.42, z=0..0.5, y=0.2..0.4
        // -------------------------------------------------------

        // 1) Bottom-left arm (deepest - draw first)
        this._drawBoxFaces(0, 0, 0, 0.5, 0.2, 2.0, '90',
            {top: true, left: true, front: true, right: true});

        // 2) Top-left arm
        this._drawBoxFaces(0, 0.2, 0, 0.4, 0.2, 2.0, '0',
            {top: true, left: true, front: true, right: true});

        // 3) Bottom-right arm
        this._drawBoxFaces(0.5, 0, 0, 2.92, 0.2, 0.5, '90',
            {top: true, front: true, back: true});

        // 4) Top-right arm (closest to camera - draw last)
        this._drawBoxFaces(0.42, 0.2, 0, 3.0, 0.2, 0.5, '0',
            {top: true, front: true, back: true});

        // Dimension annotations
        this._drawAllDimensions();
    },

    // ---------------------------------------------------------------
    // Draw selected faces of an axis-aligned box
    //   (x,y,z) = origin corner,  (w,h,d) = size in X, Y, Z
    //   faces = {top, left, front, right, back}
    // ---------------------------------------------------------------
    _drawBoxFaces : function (x, y, z, w, h, d, texKey, faces) {
        var img = this.images[texKey];

        // Draw order within box: back/interior faces first, then
        // primary faces so they paint over correctly.

        // +Z back face (interior step face)
        if (faces.back) {
            this._drawTexturedFace(
                this._project(x,   y,   z+d),
                this._project(x+w, y,   z+d),
                this._project(x+w, y+h, z+d),
                this._project(x,   y+h, z+d),
                img, 0.50
            );
        }

        // +X right face (interior step face)
        if (faces.right) {
            this._drawTexturedFace(
                this._project(x+w, y,   z),
                this._project(x+w, y,   z+d),
                this._project(x+w, y+h, z+d),
                this._project(x+w, y+h, z),
                img, 0.45
            );
        }

        // +Y top face
        if (faces.top) {
            this._drawTexturedFace(
                this._project(x,   y+h, z),
                this._project(x+w, y+h, z),
                this._project(x+w, y+h, z+d),
                this._project(x,   y+h, z+d),
                img, 0.05
            );
        }

        // -X left face
        if (faces.left) {
            this._drawTexturedFace(
                this._project(x, y,   z),
                this._project(x, y,   z+d),
                this._project(x, y+h, z+d),
                this._project(x, y+h, z),
                img, 0.30
            );
        }

        // -Z front face
        if (faces.front) {
            this._drawTexturedFace(
                this._project(x,   y,   z),
                this._project(x+w, y,   z),
                this._project(x+w, y+h, z),
                this._project(x,   y+h, z),
                img, 0.15
            );
        }
    },

    // ---------------------------------------------------------------
    // Draw one textured quadrilateral face with shading
    //   p0→p1 = U direction,  p0→p3 = V direction
    // ---------------------------------------------------------------
    _drawTexturedFace : function (p0, p1, p2, p3, img, darken) {
        var ctx = this.ctx;

        // Edge vectors on screen
        var v1x = p1.x - p0.x,  v1y = p1.y - p0.y;
        var v2x = p3.x - p0.x,  v2y = p3.y - p0.y;

        var len1 = Math.sqrt(v1x * v1x + v1y * v1y);
        var len2 = Math.sqrt(v2x * v2x + v2y * v2y);

        if (len1 < 0.5 || len2 < 0.5) return; // degenerate

        ctx.save();

        // Clip to the face polygon
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.clip();

        // Affine transform: local rectangle → screen parallelogram
        // (0,0)→p0,  (1,0)→p0 + v1_unit,  (0,1)→p0 + v2_unit
        ctx.setTransform(
            v1x / len1, v1y / len1,
            v2x / len2, v2y / len2,
            p0.x, p0.y
        );

        // Fill with wood-grain texture (tiled via pattern)
        if (img && img.complete) {
            var pattern = ctx.createPattern(img, 'repeat');
            ctx.fillStyle = pattern;
        } else {
            ctx.fillStyle = '#8b7355';
        }
        ctx.fillRect(-4, -4, len1 + 8, len2 + 8);

        // Shading overlay
        ctx.fillStyle = 'rgba(0, 0, 0, ' + darken + ')';
        ctx.fillRect(-4, -4, len1 + 8, len2 + 8);

        ctx.restore();

        // White wireframe edges
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.lineJoin = 'round';
        ctx.stroke();
    },

    // ---------------------------------------------------------------
    // RGB coordinate axes (like a 3D modelling tool)
    // ---------------------------------------------------------------
    _drawAxes : function () {
        var origin = this._project(3.55, -0.1, -0.15);

        // Red axis   → +Z direction (upper-left on screen)
        this._drawLine(origin,
            this._project(3.55, -0.1, 2.0),   '#ff0000', 1.5);

        // Green axis → +Y direction (straight up on screen)
        this._drawLine(origin,
            this._project(3.55, 2.0, -0.15),  '#00ff00', 1.5);

        // Blue axis  → -X direction (lower-left on screen)
        this._drawLine(origin,
            this._project(0.5, -0.1, -0.15), '#0000ff', 1.5);
    },

    _drawLine : function (a, b, color, width) {
        var ctx = this.ctx;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = width || 1;
        ctx.stroke();
    },

    // ---------------------------------------------------------------
    // Dimension annotations with extension lines, diamonds, and labels
    // ---------------------------------------------------------------
    _drawAllDimensions : function () {

        // --- LEFT SIDE ---
        // Depth of left arm: Z = 0 → 2m
        this._drawDimLine(
            {x:0, y:0, z:0}, {x:0, y:0, z:2.0},
            {x:-0.2, y:0, z:0}, '2m');

        // Bottom layer height at back-left corner
        this._drawDimLine(
            {x:0, y:0, z:2.0}, {x:0, y:0.2, z:2.0},
            {x:-0.12, y:0, z:0.08}, '0.2m');

        // Top layer height at back-left corner
        this._drawDimLine(
            {x:0, y:0.2, z:2.0}, {x:0, y:0.4, z:2.0},
            {x:-0.12, y:0, z:0.08}, '0.2m');

        // --- TOP BACK ---
        // Width of top-left block: X = 0 → 0.4m
        this._drawDimLine(
            {x:0, y:0.4, z:2.0}, {x:0.4, y:0.4, z:2.0},
            {x:0, y:0, z:0.15}, '0.4m');

        // Gap: X = 0.4 → 0.42m
        this._drawDimLine(
            {x:0.4, y:0.4, z:2.0}, {x:0.42, y:0.4, z:2.0},
            {x:0, y:0, z:0.15}, '0.02m');

        // Inner depth: Z = 0 → 2m at the step
        this._drawDimLine(
            {x:0.4, y:0.2, z:0}, {x:0.4, y:0.2, z:2.0},
            {x:0.12, y:0, z:0}, '2m');

        // --- TOP RIGHT ---
        // Length of top-right block: 3m
        this._drawDimLine(
            {x:0.42, y:0.4, z:0.5}, {x:3.42, y:0.4, z:0.5},
            {x:0, y:0, z:0.2}, '3m');

        // --- BOTTOM FRONT ---
        // Left block width: 0.5m
        this._drawDimLine(
            {x:0, y:0, z:0}, {x:0.5, y:0, z:0},
            {x:0, y:-0.15, z:0}, '0.5m');

        // Right extent: 0.54m label
        this._drawDimLine(
            {x:0.5, y:0, z:0}, {x:3.42, y:0, z:0},
            {x:0, y:-0.15, z:0}, '0.54m');

        // --- RIGHT SIDE ---
        // Depth of right arm: 0.5m
        this._drawDimLine(
            {x:3.42, y:0, z:0}, {x:3.42, y:0, z:0.5},
            {x:0.18, y:0, z:0}, '0.5m');

        // Top layer height at right corner
        this._drawDimLine(
            {x:3.42, y:0.2, z:0.5}, {x:3.42, y:0.4, z:0.5},
            {x:0.12, y:0, z:0.08}, '0.2m');
    },

    // ---------------------------------------------------------------
    // Single dimension line with extension lines + diamonds + label
    // ---------------------------------------------------------------
    _drawDimLine : function (start3D, end3D, offset, text) {
        var ctx = this.ctx;

        // Anchor points on the object surface
        var objS = this._project(start3D.x, start3D.y, start3D.z);
        var objE = this._project(end3D.x,   end3D.y,   end3D.z);

        // Dimension line endpoints (offset outward)
        var dimS = this._project(
            start3D.x + offset.x, start3D.y + offset.y, start3D.z + offset.z);
        var dimE = this._project(
            end3D.x + offset.x, end3D.y + offset.y, end3D.z + offset.z);

        // Extension lines (object surface → dim line)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(objS.x, objS.y); ctx.lineTo(dimS.x, dimS.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(objE.x, objE.y); ctx.lineTo(dimE.x, dimE.y);
        ctx.stroke();

        // Main dimension line
        ctx.beginPath();
        ctx.moveTo(dimS.x, dimS.y);
        ctx.lineTo(dimE.x, dimE.y);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Diamond markers at each end
        this._drawDiamond(dimS.x, dimS.y);
        this._drawDiamond(dimE.x, dimE.y);

        // Label (rotated to follow the line direction)
        var midX = (dimS.x + dimE.x) / 2;
        var midY = (dimS.y + dimE.y) / 2;
        var angle = Math.atan2(dimE.y - dimS.y, dimE.x - dimS.x);

        // Flip text upright if it would render upside-down
        if (angle > Math.PI / 2 || angle < -Math.PI / 2) {
            angle += Math.PI;
        }

        ctx.save();
        ctx.translate(midX, midY);
        ctx.rotate(angle);
        ctx.font = 'bold 11px Arial, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
        ctx.shadowBlur = 4;
        ctx.fillText(text, 0, -3);
        ctx.restore();
    },

    // Small white diamond marker
    _drawDiamond : function (x, y) {
        var ctx = this.ctx;
        var s = 3.5;
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s, y);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
    }
};