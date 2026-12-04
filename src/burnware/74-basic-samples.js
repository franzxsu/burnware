/* ============================================================
   BurnBASIC, part 5: the programs that come with it, in C:\BASIC.
   Open any of them, press F5, then change things and run it again.
   ============================================================ */
const BASIC_SAMPLES = {
  'HELLO.BAS': `' HELLO.BAS - your first BurnBASIC program
' Press F5 to run it. Then change something and run it again.
CLS
COLOR 14: PRINT "Hello from BurnBASIC!"
COLOR 7
PRINT
INPUT "What is your name"; nm$
PRINT
FOR i = 1 TO 15
  COLOR i
  PRINT TAB(i); "Hello, "; nm$; "!"
NEXT i
COLOR 7
PRINT
PRINT "That was a FOR loop. Try changing the 15 to 5."
`,
  'STARS.BAS': `' STARS.BAS - flying through space. Press any key to land.
SCREEN 13
RANDOMIZE TIMER
CONST N = 220
DIM x(N), y(N), z(N)
FOR i = 1 TO N
  x(i) = RND * 640 - 320: y(i) = RND * 400 - 200: z(i) = RND * 255 + 1
NEXT i
DO
  FOR i = 1 TO N
    PSET (160 + x(i) * 48 / z(i), 100 + y(i) * 48 / z(i)), 0
    z(i) = z(i) - 3
    IF z(i) < 1 THEN z(i) = 255: x(i) = RND * 640 - 320: y(i) = RND * 400 - 200
    c = 31 - z(i) \\ 16
    PSET (160 + x(i) * 48 / z(i), 100 + y(i) * 48 / z(i)), c
  NEXT i
  WAIT &H3DA, 8
LOOP WHILE INKEY$ = ""
SCREEN 0
PRINT "Back on Earth."
`,
  'FIREWORK.BAS': `' FIREWORK.BAS - happy new year, 1998. Press any key to stop.
SCREEN 13
RANDOMIZE TIMER
CONST P = 90
DIM px(P), py(P), vx(P), vy(P)
DO
  CLS
  ' a rocket goes up
  x = 60 + RND * 200: y = 199: top = 40 + RND * 60
  SOUND 300, 1
  DO WHILE y > top
    PSET (x, y), 14
    WAIT &H3DA, 8
    PSET (x, y), 6
    y = y - 3
  LOOP
  ' and bursts
  hue = 32 + INT(RND * 24)
  FOR i = 1 TO P
    a = RND * 6.2832: s = RND * 2.5 + .4
    px(i) = x: py(i) = y: vx(i) = COS(a) * s: vy(i) = SIN(a) * s
  NEXT i
  SOUND 80, 2: SOUND 60, 3
  FOR t = 1 TO 70
    FOR i = 1 TO P
      PSET (px(i), py(i)), 0
      px(i) = px(i) + vx(i): py(i) = py(i) + vy(i): vy(i) = vy(i) + .04
      IF t < 45 THEN c = hue ELSE c = hue + 72
      IF t < 68 THEN PSET (px(i), py(i)), c
    NEXT i
    WAIT &H3DA, 8
  NEXT t
LOOP WHILE INKEY$ = ""
`,
  'SNAKE.BAS': `' SNAKE.BAS - eat the stars. Arrow keys steer. Esc quits.
DEFINT A-Z
DIM sx(800), sy(800)
RANDOMIZE TIMER
start:
COLOR 7, 0: CLS
COLOR 9
FOR i = 2 TO 79: LOCATE 2, i: PRINT CHR$(205);: LOCATE 25, i: PRINT CHR$(205);: NEXT i
FOR i = 3 TO 24: LOCATE i, 1: PRINT CHR$(186);: LOCATE i, 80: PRINT CHR$(186);: NEXT i
LOCATE 2, 1: PRINT CHR$(201);: LOCATE 2, 80: PRINT CHR$(187);
LOCATE 25, 1: PRINT CHR$(200);: LOCATE 25, 80: PRINT CHR$(188);
n = 5: dx = 1: dy = 0: score = 0
FOR i = 1 TO n: sx(i) = 40 - i: sy(i) = 13: NEXT i
GOSUB food
DO
  k$ = INKEY$
  SELECT CASE k$
    CASE CHR$(0) + "H"
      IF dy = 0 THEN dx = 0: dy = -1
    CASE CHR$(0) + "P"
      IF dy = 0 THEN dx = 0: dy = 1
    CASE CHR$(0) + "K"
      IF dx = 0 THEN dx = -1: dy = 0
    CASE CHR$(0) + "M"
      IF dx = 0 THEN dx = 1: dy = 0
    CASE CHR$(27)
      COLOR 7, 0: CLS: END
  END SELECT
  ' the tail end is rubbed out, everything shuffles up, a new head is drawn
  LOCATE sy(n), sx(n): PRINT " ";
  FOR i = n TO 2 STEP -1: sx(i) = sx(i - 1): sy(i) = sy(i - 1): NEXT i
  sx(1) = sx(1) + dx: sy(1) = sy(1) + dy
  hx = sx(1): hy = sy(1)
  IF hx < 2 OR hx > 79 OR hy < 3 OR hy > 24 THEN GOTO dead
  FOR i = 2 TO n
    IF sx(i) = hx AND sy(i) = hy THEN GOTO dead
  NEXT i
  IF hx = fx AND hy = fy THEN
    score = score + 10
    FOR i = n + 1 TO n + 3: sx(i) = sx(n): sy(i) = sy(n): NEXT i
    n = n + 3
    SOUND 1200, 1
    GOSUB food
  END IF
  COLOR 2: LOCATE sy(2), sx(2): PRINT CHR$(219);
  COLOR 10: LOCATE hy, hx: PRINT CHR$(219);
  COLOR 15: LOCATE 1, 2: PRINT "SNAKE    Score:"; score;
  ' wait a moment (a bit longer going up and down: the rows are taller)
  w! = .075: IF dy <> 0 THEN w! = .11
  t! = TIMER: DO: LOOP WHILE TIMER - t! < w!
LOOP

dead:
SOUND 150, 4: SOUND 100, 8
COLOR 12: LOCATE 12, 31: PRINT "  G A M E   O V E R  ";
COLOR 7: LOCATE 14, 30: PRINT " Score:"; score; "  Again? (Y/N) ";
DO: k$ = UCASE$(INKEY$): LOOP UNTIL k$ = "Y" OR k$ = "N" OR k$ = CHR$(27)
IF k$ = "Y" THEN GOTO start
COLOR 7, 0: CLS
END

food:
DO
  fx = INT(RND * 78) + 2: fy = INT(RND * 22) + 3
  ok = 1
  FOR i = 1 TO n
    IF sx(i) = fx AND sy(i) = fy THEN ok = 0
  NEXT i
LOOP UNTIL ok
COLOR 14: LOCATE fy, fx: PRINT "*";
RETURN
`,
  'MUSIC.BAS': `' MUSIC.BAS - "Rain on the Roof", a tune for the PC speaker
' PLAY reads a little music language:
'   A to G are notes (# is sharp), O sets the octave, < and > go down and up
'   L is note length (4 = quarter, 8 = eighth), T is tempo, P is a pause
CLS
COLOR 11: PRINT
PRINT "   ~ Rain on the Roof ~"
COLOR 8: PRINT "   a tune for the PC speaker": PRINT
RESTORE song
DO
  READ ph$
  IF ph$ = "END" THEN EXIT DO
  READ col
  COLOR col: PRINT "   "; ph$
  PLAY ph$
LOOP
COLOR 7: PRINT
PRINT "   Change the DATA lines below to write your own song."
END

song:
DATA "T150 MN O4 L8 E D E G A4 G E", 10
DATA "D C D E G4 E4", 2
DATA "E D E G A > C < A G", 10
DATA "E G A G E D C4", 2
DATA "L16 C D E G A G E D L8 C D E4 P8", 11
DATA "O4 L8 A G A > C D4 C < A", 3
DATA "G E G A G4 E D", 11
DATA "C D E G E D L4 C. P4", 3
DATA "END", 0
`,
  'MANDEL.BAS': `' MANDEL.BAS - the Mandelbrot set, worked out one pixel at a time.
' On a 1997 computer this took all lunch. Change maxit to see more detail.
SCREEN 13
maxit = 48
FOR py = 0 TO 199
  FOR px = 0 TO 319
    x0 = (px - 215) / 92: y0 = (py - 100) / 77
    x = 0: y = 0: i = 0
    DO WHILE x * x + y * y < 4 AND i < maxit
      xt = x * x - y * y + x0
      y = 2 * x * y + y0
      x = xt
      i = i + 1
    LOOP
    IF i = maxit THEN PSET (px, py), 0 ELSE PSET (px, py), 32 + (i * 3) MOD 72
  NEXT px
NEXT py
SOUND 880, 2
SLEEP
`,
  'CASTLES.BAS': `' CASTLES.BAS - two castles, some hills and a lot of gunpowder.
' For two players. Type an angle and a power. Mind the wind.
DECLARE SUB DrawCastle (x, y, c)
DECLARE SUB Boom (x, y, r)
SCREEN 13
RANDOMIZE TIMER
DIM SHARED h(319)
newgame:
CLS
CIRCLE (290, 28), 10, 14: PAINT (290, 28), 14, 14
FOR i = 1 TO 40: PSET (RND * 320, RND * 90), 24: NEXT i
b = 135 + RND * 25: ph = RND * 6: f = RND * .02 + .012
FOR x = 0 TO 319
  h(x) = b - SIN(x * f + ph) * 32 - SIN(x * .09) * 5
NEXT x
x1 = 22 + INT(RND * 40): x2 = 258 + INT(RND * 40)
FOR x = x1 - 11 TO x1 + 11: h(x) = h(x1): NEXT x
FOR x = x2 - 11 TO x2 + 11: h(x) = h(x2): NEXT x
FOR x = 0 TO 319
  LINE (x, h(x))-(x, 199), 120
  PSET (x, h(x)), 10
NEXT x
DrawCastle x1, h(x1), 9
DrawCastle x2, h(x2), 12
p = 1
DO
  w = (RND - .5) * .03
  LINE (0, 0)-(319, 25), 0, BF
  IF p = 1 THEN COLOR 9 ELSE COLOR 12
  LOCATE 1, 1: PRINT "Player"; p;
  COLOR 7: PRINT "  wind ";
  IF w < 0 THEN PRINT "<"; ELSE PRINT ">";
  PRINT INT(ABS(w) * 1000)
  INPUT "Angle (0-90)"; ang
  INPUT "Power (1-100)"; pw
  LINE (0, 0)-(319, 25), 0, BF
  IF p = 1 THEN cx = x1: dir = 1 ELSE cx = x2: dir = -1
  x = cx: y = h(cx) - 16
  vx = COS(ang * 3.14159 / 180) * pw / 11 * dir
  vy = -SIN(ang * 3.14159 / 180) * pw / 11
  SOUND 120, 1
  hit = 0
  DO
    x = x + vx: y = y + vy: vy = vy + .06: vx = vx + w
    IF x < 0 OR x > 319 OR y > 199 THEN EXIT DO
    IF ABS(x - x1) < 10 AND y > h(x1) - 15 THEN hit = 1: EXIT DO
    IF ABS(x - x2) < 10 AND y > h(x2) - 15 THEN hit = 2: EXIT DO
    IF y >= h(INT(x)) THEN Boom x, y, 9: EXIT DO
    IF y >= 0 THEN
      under = POINT(x, y)
      PSET (x, y), 15
      WAIT &H3DA, 8
      PSET (x, y), under
    END IF
  LOOP
  IF hit THEN
    IF hit = 1 THEN Boom x1, h(x1) - 6, 18 ELSE Boom x2, h(x2) - 6, 18
    winner = 3 - hit
    COLOR 14: LOCATE 2, 8: PRINT "Player"; winner; "wins!"
    IF winner = p THEN PLAY "T180 O4 L8 C E G > C4" ELSE PLAY "T120 O3 L4 G E C"
    LOCATE 4, 8: PRINT "Again? (Y/N)"
    DO: k$ = UCASE$(INKEY$): LOOP UNTIL k$ = "Y" OR k$ = "N"
    IF k$ = "Y" THEN GOTO newgame
    SCREEN 0: END
  END IF
  p = 3 - p
LOOP

SUB Boom (x, y, r)
  FOR k = 1 TO r STEP 2
    CIRCLE (x, y), k, 40 + (k MOD 3) * 2
    SOUND 60 + RND * 80, .3
  NEXT k
  ' blow a hole in the hill
  FOR dy = -r TO r
    dx = SQR(r * r - dy * dy)
    LINE (x - dx, y + dy)-(x + dx, y + dy), 0
  NEXT dy
  FOR xx = INT(x - r) TO INT(x + r)
    IF xx >= 0 AND xx <= 319 THEN
      d = SQR(ABS(r * r - (xx - x) ^ 2))
      IF h(xx) < y + d AND h(xx) > y - d THEN h(xx) = y + d
    END IF
  NEXT xx
END SUB

SUB DrawCastle (x, y, c)
  LINE (x - 8, y - 10)-(x + 8, y), c, BF
  LINE (x - 8, y - 14)-(x - 5, y - 10), c, BF
  LINE (x - 1, y - 14)-(x + 1, y - 10), c, BF
  LINE (x + 5, y - 14)-(x + 8, y - 10), c, BF
  LINE (x - 2, y - 5)-(x + 2, y), 0, BF
END SUB
`,
  'PLASMA.BAS': `' PLASMA.BAS - the demoscene plasma, in chunky 4x4 pixels. Any key stops.
' Four sine waves added together. Change the numbers after the / signs.
SCREEN 13
DO
  t = TIMER * 2
  FOR y = 0 TO 49
    FOR x = 0 TO 79
      v = SIN(x / 7 + t) + SIN(y / 5 - t) + SIN((x + y) / 9 + t / 2) + SIN(SQR(x * x + y * y) / 6)
      c = 32 + INT((v + 4) * 9) MOD 72
      LINE (x * 4, y * 4)-(x * 4 + 3, y * 4 + 3), c, BF
    NEXT x
  NEXT y
LOOP WHILE INKEY$ = ""
`,
  'CUBE.BAS': `' CUBE.BAS - a spinning wireframe cube. 3D, the 1993 way. Any key stops.
SCREEN 13
DIM vx(8), vy(8), vz(8), px(8), py(8), ox(8), oy(8), e1(12), e2(12)
FOR i = 1 TO 8: READ vx(i), vy(i), vz(i): NEXT i
FOR i = 1 TO 12: READ e1(i), e2(i): NEXT i
' the 8 corners, then which corners each of the 12 edges joins
DATA -1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1
DATA 1,2, 2,3, 3,4, 4,1, 5,6, 6,7, 7,8, 8,5, 1,5, 2,6, 3,7, 4,8
DO
  a = a + .03: b = b + .021
  FOR i = 1 TO 8
    ' turn around the up axis, then around the side axis, then squash for distance
    x2 = vx(i) * COS(a) - vz(i) * SIN(a): z2 = vx(i) * SIN(a) + vz(i) * COS(a)
    y2 = vy(i) * COS(b) - z2 * SIN(b): z3 = vy(i) * SIN(b) + z2 * COS(b)
    f = 170 / (z3 + 4)
    px(i) = 160 + x2 * f: py(i) = 100 + y2 * f * .83
  NEXT i
  WAIT &H3DA, 8
  FOR i = 1 TO 12: LINE (ox(e1(i)), oy(e1(i)))-(ox(e2(i)), oy(e2(i))), 0: NEXT i
  FOR i = 1 TO 12: LINE (px(e1(i)), py(e1(i)))-(px(e2(i)), py(e2(i))), 32 + i * 2: NEXT i
  FOR i = 1 TO 8: ox(i) = px(i): oy(i) = py(i): NEXT i
LOOP WHILE INKEY$ = ""
`,
  'MAZE.BAS': `' MAZE.BAS - digs a maze by wandering, then finds the way out.
' Any key for a new maze, Esc to stop.
DEFINT A-Z
CONST W = 31, H = 19, S = 5
DIM g(2 * W, 2 * H), v(W, H), sx(W * H + 1), sy(W * H + 1), dx(3), dy(3), opt(4)
dx(0) = 1: dx(1) = -1: dy(2) = 1: dy(3) = -1
RANDOMIZE TIMER
SCREEN 13
again:
CLS
FOR y = 0 TO 2 * H: FOR x = 0 TO 2 * W: g(x, y) = 1: NEXT x: NEXT y
FOR y = 0 TO H: FOR x = 0 TO W: v(x, y) = 0: NEXT x: NEXT y
LINE (0, 0)-((2 * W + 1) * S - 1, (2 * H + 1) * S - 1), 8, BF
' dig: step into a random unvisited neighbour; when there is none, back up
sp = 1: sx(1) = 0: sy(1) = 0: g(1, 1) = 0: px = 1: py = 1: pc = 15: GOSUB box
DO WHILE sp > 0
  cx = sx(sp): cy = sy(sp): n = 0
  FOR d = 0 TO 3
    nx = cx + dx(d): ny = cy + dy(d)
    IF nx >= 0 AND nx < W AND ny >= 0 AND ny < H THEN
      IF g(2 * nx + 1, 2 * ny + 1) = 1 THEN n = n + 1: opt(n) = d
    END IF
  NEXT d
  IF n = 0 THEN
    sp = sp - 1
  ELSE
    d = opt(INT(RND * n) + 1): nx = cx + dx(d): ny = cy + dy(d)
    g(2 * cx + 1 + dx(d), 2 * cy + 1 + dy(d)) = 0: g(2 * nx + 1, 2 * ny + 1) = 0
    pc = 15: px = 2 * cx + 1 + dx(d): py = 2 * cy + 1 + dy(d): GOSUB box
    px = 2 * nx + 1: py = 2 * ny + 1: GOSUB box
    sp = sp + 1: sx(sp) = nx: sy(sp) = ny
    steps = steps + 1: IF steps MOD 5 = 0 THEN WAIT &H3DA, 8
  END IF
LOOP
' solve: the same trick, but only through open passages, from top left to bottom right
sp = 1: sx(1) = 0: sy(1) = 0: v(0, 0) = 1: px = 1: py = 1: pc = 12: GOSUB box
DO
  cx = sx(sp): cy = sy(sp)
  IF cx = W - 1 AND cy = H - 1 THEN EXIT DO
  moved = 0
  FOR d = 0 TO 3
    nx = cx + dx(d): ny = cy + dy(d)
    IF nx >= 0 AND nx < W AND ny >= 0 AND ny < H THEN
      IF v(nx, ny) = 0 AND g(2 * cx + 1 + dx(d), 2 * cy + 1 + dy(d)) = 0 THEN
        v(nx, ny) = 1: sp = sp + 1: sx(sp) = nx: sy(sp) = ny
        pc = 12: px = 2 * cx + 1 + dx(d): py = 2 * cy + 1 + dy(d): GOSUB box
        px = 2 * nx + 1: py = 2 * ny + 1: GOSUB box
        moved = 1: EXIT FOR
      END IF
    END IF
  NEXT d
  IF moved = 0 THEN
    ' a dead end: grey it out and back up
    pc = 7: px = 2 * cx + 1: py = 2 * cy + 1: GOSUB box
    px = cx + sx(sp - 1) + 1: py = cy + sy(sp - 1) + 1: GOSUB box
    sp = sp - 1
  END IF
  WAIT &H3DA, 8
LOOP
PLAY "T200 O4 L16 C E G > C"
DO: k$ = INKEY$: LOOP WHILE k$ = ""
IF k$ <> CHR$(27) THEN GOTO again
END

box:
LINE (px * S, py * S)-(px * S + S - 1, py * S + S - 1), pc, BF
RETURN
`,
  'BREAKOUT.BAS': `' BREAKOUT.BAS - Left and Right arrows move the bat. Esc quits.
SCREEN 13
RANDOMIZE TIMER
DIM b(13, 6)
start:
CLS
FOR r = 1 TO 6
  FOR c = 1 TO 13
    b(c, r) = 1
    LINE ((c - 1) * 24 + 5, r * 8 + 16)-((c - 1) * 24 + 26, r * 8 + 21), 38 + r * 2, BF
  NEXT c
NEXT r
remain = 78: lives = 3: score = 0
newball:
px = 140: bx = 160: by = 140: vx = 1.8 * SGN(RND - .5): vy = -2.6
LINE (0, 184)-(319, 199), 0, BF
DO
  k$ = INKEY$
  IF k$ = CHR$(0) + "K" THEN px = px - 14
  IF k$ = CHR$(0) + "M" THEN px = px + 14
  IF k$ = CHR$(27) THEN SCREEN 0: END
  IF px < 0 THEN px = 0
  IF px > 280 THEN px = 280
  LINE (0, 186)-(319, 189), 0, BF: LINE (px, 186)-(px + 39, 189), 15, BF
  LINE (bx - 1, by - 1)-(bx + 1, by + 1), 0, BF
  bx = bx + vx: by = by + vy
  IF bx < 2 THEN bx = 2: vx = -vx
  IF bx > 317 THEN bx = 317: vx = -vx
  IF by < 12 THEN by = 12: vy = -vy
  ' the bat: where the ball lands on it decides which way it goes
  IF vy > 0 AND by >= 184 AND by <= 190 AND bx >= px - 2 AND bx <= px + 41 THEN
    vy = -ABS(vy): vx = (bx - (px + 20)) / 8: SOUND 300, .5
  END IF
  IF by > 199 THEN
    lives = lives - 1: SOUND 90, 6
    IF lives = 0 THEN GOTO over
    GOTO newball
  END IF
  c = INT((bx - 4) / 24) + 1: r = INT((by - 16) / 8)
  IF r >= 1 AND r <= 6 AND c >= 1 AND c <= 13 THEN
    IF b(c, r) = 1 THEN
      b(c, r) = 0: vy = -vy: score = score + (7 - r) * 10: remain = remain - 1
      LINE ((c - 1) * 24 + 5, r * 8 + 16)-((c - 1) * 24 + 26, r * 8 + 21), 0, BF
      SOUND 500 + (7 - r) * 90, .4
      IF remain = 0 THEN GOTO won
    END IF
  END IF
  LINE (bx - 1, by - 1)-(bx + 1, by + 1), 14, BF
  COLOR 7: LOCATE 1, 1: PRINT "Score"; score; "   Balls"; lives; " ";
  WAIT &H3DA, 8
LOOP
won:
COLOR 10: LOCATE 12, 14: PRINT "YOU CLEARED IT!": PLAY "T180 O4 L8 C E G > C4"
GOTO again
over:
COLOR 12: LOCATE 12, 15: PRINT "GAME  OVER"
again:
COLOR 7: LOCATE 14, 11: PRINT "Again? (Y/N)"
DO: k$ = UCASE$(INKEY$): LOOP UNTIL k$ = "Y" OR k$ = "N" OR k$ = CHR$(27)
IF k$ = "Y" THEN GOTO start
SCREEN 0
`,
};
/* found on a floppy disk with STATION 7 written on it in marker */
const BASIC_LUZ = {
  'GUESS.BAS': `' GUESS.BAS - by Luz, 1997
' Migs says he can beat any game I make. ok Migs. try this one.
' (it cheats. if you are reading this you looked at the code. hi.)
RANDOMIZE TIMER
CLS
COLOR 14: PRINT "  G U E S S   M Y   N U M B E R": COLOR 7
PRINT
PRINT "  I am thinking of a number from 1 to 100."
PRINT "  You get 7 tries. I will say higher or lower."
PRINT
lo = 1: hi = 100
FOR try = 1 TO 7
  COLOR 8: PRINT "  try"; try; "of 7": COLOR 7
  INPUT "  Your guess"; g
  ' the number is not picked yet. it is whatever makes you wrong.
  IF g < lo THEN
    PRINT "  Higher."
  ELSEIF g > hi THEN
    PRINT "  Lower."
  ELSEIF lo = hi THEN
    COLOR 10: PRINT "  ...fine. It was"; g; ". You win.": COLOR 7
    PRINT "  (I will make a harder one.)"
    END
  ELSEIF g - lo >= hi - g THEN
    hi = g - 1: PRINT "  Lower."
  ELSE
    lo = g + 1: PRINT "  Higher."
  END IF
  PRINT
NEXT try
n = lo + INT(RND * (hi - lo + 1))
COLOR 12: PRINT "  HA! It was"; n; ". Better luck next time, Migs.": COLOR 7
`,
  'FIREFLY.BAS': `' FIREFLY.BAS
' by Luz N. - Station 7, Kubo Net Cafe, 1997
' Ate Bing says I can stay until 6 if I am quiet.
' this is the field behind our house, at night.
SCREEN 13
RANDOMIZE TIMER
CONST F = 45
DIM fx(F), fy(F), ph(F), un(F)
FOR i = 1 TO 70: PSET (RND * 320, RND * 110), 20 + INT(RND * 6): NEXT i
CIRCLE (60, 34), 12, 15: PAINT (60, 34), 15, 15
CIRCLE (66, 31), 11, 0: PAINT (66, 31), 0, 0
FOR x = 0 TO 319
  y = 150 + SIN(x / 40) * 8 + SIN(x / 13) * 3
  LINE (x, y)-(x, 199), 192
  PSET (x, y), 120
NEXT x
FOR i = 1 TO F
  fx(i) = RND * 320: fy(i) = 70 + RND * 125: ph(i) = RND * 6.28
  un(i) = POINT(fx(i), fy(i))
NEXT i
DO
  FOR i = 1 TO F
    PSET (fx(i), fy(i)), un(i)
    fx(i) = fx(i) + (RND - .5) * 1.4: fy(i) = fy(i) + (RND - .5) * .9
    IF fy(i) < 60 THEN fy(i) = 60
    IF fy(i) > 196 THEN fy(i) = 196
    IF fx(i) < 0 THEN fx(i) = 319
    IF fx(i) > 319 THEN fx(i) = 0
    un(i) = POINT(fx(i), fy(i))
    ph(i) = ph(i) + .04 + RND * .04
    s = SIN(ph(i))
    IF s > .75 THEN
      c = 46
    ELSEIF s > .35 THEN
      c = 118
    ELSE
      c = un(i)
    END IF
    PSET (fx(i), fy(i)), c
  NEXT i
  WAIT &H3DA, 8
LOOP WHILE INKEY$ = ""
`,
};
const BASIC_README = `BurnBASIC
=========

These are BASIC programs. Double-click one to open it in BurnBASIC,
then press F5 (or Run > Start) to run it.

  HELLO.BAS     start here
  STARS.BAS     a starfield (SCREEN 13 graphics)
  FIREWORK.BAS  fireworks, with sound
  SNAKE.BAS     the game. arrow keys
  MUSIC.BAS     the PC speaker plays a song
  MANDEL.BAS    the Mandelbrot set, slowly
  CASTLES.BAS   artillery for two players
  PLASMA.BAS    the demoscene plasma effect
  CUBE.BAS      a spinning 3D wireframe cube
  MAZE.BAS      digs a maze, then solves it
  BREAKOUT.BAS  bat, ball, bricks

The LUZ folder was on a floppy disk with "STATION 7" written on it.

You can also run them from the Command Prompt:
  C:\\> cd basic
  C:\\BASIC> stars
`;
const basicSeed = (force) => {
  const crlf = (s) => s.replace(/\r?\n/g, '\r\n');
  if (FS.resolve('C:\\BASIC') && !force) return;
  const d = FS.mkdir('C:\\BASIC'); if (!d) return; d.icon = d.icon || 'folder';
  for (const [n, t] of Object.entries(BASIC_SAMPLES)) if (force || !FS.resolve('C:\\BASIC\\' + n)) FS.write('C:\\BASIC\\' + n, { kind: 'bas', text: crlf(t) });
  FS.write('C:\\BASIC\\README.TXT', { kind: 'txt', text: crlf(BASIC_README) });
  FS.mkdir('C:\\BASIC\\LUZ');
  for (const [n, t] of Object.entries(BASIC_LUZ)) FS.write('C:\\BASIC\\LUZ\\' + n, { kind: 'bas', text: crlf(t) });
};
{
  const load0 = FS.load.bind(FS); FS.load = function () { load0(); basicSeed(); };
  const reset0 = FS.reset.bind(FS); FS.reset = function () { reset0(); basicSeed(true); };
}
/* on the desktop next to Burn Studio, and in Start, Programs */
APP_ORDER.splice(Math.max(0, APP_ORDER.indexOf('studio') + 1), 0, 'basic');
{ const at = Desktop.items.findIndex(it => it.label === 'Burn Studio'); Desktop.items.splice(at >= 0 ? at + 1 : Desktop.items.length, 0, { label: 'BurnBASIC', icon: 'basic', open: () => WM.open('basic') }); }
