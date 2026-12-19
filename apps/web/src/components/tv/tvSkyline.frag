#version 300 es
precision highp float;

uniform vec2 resolution;
out vec4 pixel;

const vec3 cyan = vec3(.04, .83, 1.);
const vec3 pink = vec3(1., .045, .44);
const vec3 night = vec3(.019, .014, .068);
const float street = .305;

float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + 1.), f.x), f.y);
}

float glow(float distanceToLine, float width) {
  float d = distanceToLine / width;
  return 1. / (1. + d * d);
}

// Each layer uses its own block spacing. Tower coordinates run down from
// the roof in units of one block, keeping windows square on wide screens.
vec3 skyline(vec3 behind, vec2 p, float block, float offset, float depth) {
  float column = p.x / block + offset;
  vec2 id = vec2(floor(column), offset);
  float height = hash(id + 37.);
  float shape = hash(id - 13.);
  float roof = .44 + .19 * depth + .23 * height;
  if (depth == 0.) {
    // Tall landmarks frame the deck. Leave openings for the distant lights.
    if (id.x == -5. || id.x == 2.) roof = .816;
    if (id.x == 5. || id.x == -3.) roof = .754;
  }
  float aa = .85 / (block * resolution.y);
  float x = fract(column) - .5;
  float y = (roof - p.y) / block;
  float width = .245 + .187 * shape;
  vec3 neon = hash(id + 8.) < .5 ? cyan : pink;
  float edge = abs(x) - width;
  float setback = max(.0, .17 - y * .45);
  float tower = max(edge + setback * step(.38, shape), -y);
  tower = min(tower, max(abs(x + .045) - .137, -y - .11));

  float mast = .19 + .41 * hash(id + 2.);
  float wire = max(abs(x + .094) - .005, -y - mast);
  wire = min(wire, max(abs(x - .03) - .004, -y - mast * .78));
  float silhouette = min(tower, wire);
  float beacon = glow(length(vec2(x + .094, y + mast)), .013);
  vec3 body = night + vec3(.038, .042, .103) * (shape + .25);
  body *= .58 + .42 * step(-width * .45, x);
  if (tower < aa) {
    vec2 pane = vec2(x * 17., y * 16.);
    vec2 aperture = smoothstep(vec2(.18, .27), vec2(.32, .44), abs(fract(pane) - .5));
    float windows = (1. - aperture.x) * (1. - aperture.y);
    float floorLight = hash(vec2(id.x, floor(pane.y)) + offset);
    float lit = smoothstep(.54, .92, hash(floor(pane) + id) * .72 + floorLight * .48);
    body += mix(neon, vec3(.72,.75,1.), .38) * windows * lit * .52;

    // A few lit maintenance decks and a segmented vertical marquee.
    float deck = abs(fract(y * 1.7) - .5);
    body += neon * glow(deck, .011) * step(.62, hash(id + floor(y * 1.7)));
    float panel = max(abs(x + width * .40) - .07, abs(y - 1.18) - .57);
    if (shape > .47 && panel < .14) {
      float stripe = step(.26, fract((y - x * .55) * 7.));
      body += neon * (.18 * glow(max(panel, 0.), .055) + .76 * stripe * step(panel, 0.));
    }
  }
  float rail = max(abs(edge + .035), max(.44 - y, y - 2.6));
  body += neon * (.54 * glow(rail, .009) + .12 * glow(rail, .05));
  body += neon * .84 * glow(tower, .008) * step(y, .3);
  vec3 haze = mix(vec3(.12,.13,.34), vec3(.5,.067,.33), smoothstep(-.75,.73,p.x));
  vec3 result = mix(behind, mix(body, haze, depth), 1. - smoothstep(-aa, aa, silhouette));
  result += neon * .084 * glow(tower, .051) * (1. - depth);
  return result + vec3(1.,.15,.28) * beacon * (1. - depth);
}

void main() {
  vec2 p = vec2((gl_FragCoord.x - .5 * resolution.x) / resolution.y, gl_FragCoord.y / resolution.y);
  float ground = max(0., street - p.y);
  float grain = hash(gl_FragCoord.xy);
  // Mirror the same skyline into a broken, rain-slick reflection below the grid.
  vec2 city = vec2(p.x, street + abs(p.y - street));
  if (ground > 0.) {
    city.x += ground * .34 * (noise(p * vec2(18., 540.)) + grain - 1.);
  }

  vec2 uv = city * vec2(3., 7.);
  float cloud = noise(uv) * .55 + noise(uv * 2.6) * .3 + noise(uv * 7.) * .15;
  vec3 haze = mix(vec3(.11, .28, .63), vec3(.94, .075, .48), smoothstep(-.85,.43,city.x));
  vec3 color = night + haze * (.52 + cloud) * glow(city.y - .68, .144);
  color = skyline(color, city, .039, 8.1, .80);
  color = skyline(color, city, .066, -2.2, .54);
  color = skyline(color, city, .113, 3.7, .26);
  color = skyline(color, city, .16, .5, 0.);
  color += haze * (.14 + .45 * cloud) * glow(city.y - street, .081);
  color += mix(cyan, pink, smoothstep(-.55,.55,p.x)) * .38 * glow(city.y - street, .003);

  float reflection = (1. - smoothstep(.0, .035, ground)) * .72 + .28;
  color *= reflection * smoothstep(.0, .27, p.y) * (1. - .86 * smoothstep(.82, .985, p.y));
  pixel = vec4(color + (grain - .5) / 105., 1.);
}
