#version 300 es
precision highp float;

uniform vec2 resolution;
out vec4 pixel;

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

float cloud(vec2 p) {
  float sum = 0.;
  float weight = .5;
  for (int i = 0; i < 6; i++) {
    sum += weight * noise(p);
    p = mat2(1.7, 1.24, -1.24, 1.7) * p + 7.3;
    weight *= .52;
  }
  return sum;
}

float stars(vec2 p, float scale) {
  vec2 cell = floor(p * scale);
  vec2 point = .13 + .74 * vec2(hash(cell), hash(cell + 71.));
  float radius = length(fract(p * scale) - point) / scale;
  float light = pow(hash(cell - 12.), 8.);
  float size = .0004 + .00115 * light + .45 / resolution.y;
  return light * (.8 * (1. - smoothstep(0., size, radius)) + .14 * exp(-radius * 270.));
}

// Distance to the sphere along the viewing ray, in units of the scene.
float hit(vec3 ray, vec3 center, float radius) {
  float axial = dot(center, ray);
  float d = radius * radius - dot(center, center) + axial * axial;
  return d < 0. ? -1. : axial - sqrt(d);
}

void main() {
  vec2 p = (gl_FragCoord.xy - resolution * .5) / resolution.y;
  vec3 ray = normalize(vec3(p, -1.36));
  vec3 light = normalize(vec3(-.85, .62, -.19));
  vec3 world = vec3(.42, -2.15, -4.9);
  float radius = 2.39;
  float t = hit(ray, world, radius);
  float limb = length(cross(ray, world)) - radius;
  vec3 color;
  vec3 blue = vec3(.11, .52, .96);
  vec3 violet = vec3(.55, .26, .98);
  vec3 tint = mix(blue, violet, smoothstep(-.35, .83, p.x));

  if (t > 0.) {
    vec3 n = (t * ray - world) / radius;
    float edge = max(dot(-ray, n), 0.);
    vec2 uv = n.xz * vec2(5., 12.);
    float bands = cloud(uv + 2. * cloud(uv * .6));
    float reflectance = .4 + .6 * max(dot(n, light), 0.);
    color = vec3(.01,.026,.065) + tint * reflectance *
      ((.22 + .4 * bands) * exp(-edge * 4.) + .9 * exp(-edge * 14.));
  } else {
    vec2 uv = p * mat2(1.8, .85, -.9, 3.4);
    float haze = cloud(uv + 4.5);
    float filament = cloud(uv * 3. + 2.4 * haze);
    float dust = pow(max(0., haze * .68 + filament * .63 - .36), 3.);
    color = vec3(.014,.032,.084) + tint * (.07 * haze + dust * 1.5);
    color += (.85 * stars(p, 64.) + .55 * stars(p + 2., 107.)) * vec3(.84,.92,1.);
    color += tint * (.47 * exp(-limb * 5.) + .68 * exp(-limb * 40.));

    // A second, much more distant body catches the same light.
    vec3 moon = vec3(-3.52, 2.41, -10.);
    float m = hit(ray, moon, .46);
    if (m > 0.) {
      vec3 n = (m * ray - moon) / .46;
      float diffuse = max(0., dot(n, light));
      color = vec3(.039,.075,.156) + vec3(.51,.74,1.) *
        (diffuse * (.65 + .62 * cloud(n.xy * 5.)) + .24 * exp(6. * dot(n,ray)));
    }
  }
  color += vec3(.6,.87,1.) * .54 * exp(-abs(limb) * 155.);
  vec2 sun = p - vec2(-.51, -.045);
  color += vec3(.43,.7,1.) * .52 * exp(-length(sun) * 7.);
  color *= smoothstep(-.58, .15, p.y) * .87 + .12;
  float grain = (hash(gl_FragCoord.xy) - .5) / 125.;
  pixel = vec4(color + grain, 1.);
}
