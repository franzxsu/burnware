/* ============================================================
   BurnBASIC, part 4a: how it looks (the blue screen everyone's
   first program was typed into) and the quick reference.
   ============================================================ */
const BASIC_CSS = `
.bb { flex: 1; min-height: 0; display: flex; flex-direction: column; background: #0000aa; position: relative; overflow: hidden; }
.bb-name { flex: none; text-align: center; color: #aaaaaa; font: 15px/18px var(--mono); border-bottom: 1px solid #aaaaaa; position: relative; }
.bb-name span { background: #aaaaaa; color: #0000aa; padding: 0 8px; }
.bb-ta { flex: 1; min-height: 0; resize: none; border: 0; outline: 0; margin: 0; padding: 4px 8px; background: #0000aa; color: #dddddd; caret-color: #ffffff; font: 18px/20px var(--mono); white-space: pre; overflow: auto; tab-size: 4; }
.bb-ta::selection { background: #aaaaaa; color: #0000aa; }
.bb-ta::-webkit-scrollbar { width: 14px; height: 14px; background: #00aaaa; } .bb-ta::-webkit-scrollbar-thumb { background: #000; border: 3px solid #00aaaa; }
.bb-status { flex: none; display: flex; gap: 10px; background: #00aaaa; color: #000; font: 16px/20px var(--mono); padding: 0 8px; white-space: nowrap; overflow: hidden; }
.bb-status .msg { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.bb-status button { font: inherit; background: none; border: 0; padding: 0; color: inherit; cursor: pointer; }
.bb-status button:hover { color: #fff; }
.bb-status .err { color: #aa0000; }
.bb-out { position: absolute; inset: 0; background: #000; display: none; flex-direction: column; z-index: 2; }
.bb.running .bb-out { display: flex; }
.bb-view { flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; touch-action: none; }
.bb-view canvas { image-rendering: pixelated; image-rendering: crisp-edges; display: block; background: #000; }
.bb-pad { flex: none; display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; padding: 4px; background: #202020; }
.bb-pad button { min-width: 40px; height: 34px; padding: 0 8px; font: 15px var(--mono); background: #c0c0c0; color: #000; border: 0; box-shadow: inset 1px 1px #fff, inset -1px -1px #404040; touch-action: none; }
.bb-pad button:active, .bb-pad button.held { box-shadow: inset 1px 1px #404040, inset -1px -1px #fff; background: #a8a8a8; }
.bb-pad .k { display: none; } .bb-pad .stop { background: #c03030; color: #fff; }
.bb-pad .hint { color: #aaa; font: 14px/34px var(--mono); padding: 0 6px; }
@media (max-width: 600px) { .bb-ta { font-size: 15px; line-height: 17px; } .bb-status { font-size: 13px; } .bb-box { font-size: 15px; } }
@media (pointer: coarse) { .bb-pad .k { display: inline-block; } .bb-pad .hint { display: none; } }
.bb-kbd { position: absolute; left: -9999px; top: 0; width: 10px; height: 10px; opacity: 0; }
.bb-dlg { position: absolute; inset: 0; z-index: 3; display: grid; place-items: center; background: rgba(0, 0, 0, .35); padding: 12px; }
.bb-box { background: #aaaaaa; color: #000; font: 17px/21px var(--mono); box-shadow: 8px 8px 0 #000; border: 2px solid #fff; outline: 2px solid #aaaaaa; max-width: 100%; max-height: 100%; display: flex; flex-direction: column; min-width: min(380px, 100%); }
.bb-box h3 { margin: 0; text-align: center; font: inherit; padding: 2px 0; border-bottom: 2px solid #fff; }
.bb-box .body { overflow: auto; padding: 8px 12px; white-space: pre-wrap; flex: 1; min-height: 0; }
.bb-box .row { display: block; width: 100%; text-align: left; font: inherit; background: none; border: 0; padding: 1px 6px; cursor: pointer; color: #000; white-space: nowrap; }
.bb-box .row:hover, .bb-box .row:focus { background: #000; color: #aaaaaa; outline: 0; }
.bb-box .row small { color: #444; font: inherit; } .bb-box .row:hover small { color: #888; }
.bb-box .btns { display: flex; justify-content: center; gap: 14px; padding: 6px; border-top: 2px solid #fff; }
.bb-box .btns button { font: inherit; background: none; border: 0; cursor: pointer; color: #000; } .bb-box .btns button:hover { color: #fff; }
.bb-box b { color: #fff; font-weight: normal; } .bb-box i { color: #0000aa; font-style: normal; }
`;
const BASIC_HELP = `<b>Running</b>
  F5 runs the program.  Ctrl+Break (or Ctrl+C, or Stop) stops it.
  Programs are saved in C:\\BASIC. Double-click a .BAS file to open it.

<b>Text</b>
  <i>PRINT</i> "Hi"; x       ; keeps going on the same line, , jumps to the next column
  <i>INPUT</i> "Name"; n$    asks a question and waits for Enter
  <i>CLS</i>  <i>COLOR</i> fg, bg  <i>LOCATE</i> row, col   (80 x 25 in SCREEN 0)
  <i>INKEY$</i>             the key being pressed now, or "" (arrows: CHR$(0) + "H" "P" "K" "M")

<b>Variables</b>
  x = 5   name$ = "Luz"   score% = 0   <i>DIM</i> a(100)   <i>CONST</i> PI = 3.14159
  $ is text, % a whole number. Arrays start at 0. <i>DIM SHARED</i> lets SUBs see them.

<b>Deciding and looping</b>
  <i>IF</i> x > 5 <i>THEN</i> ... <i>ELSEIF</i> ... <i>ELSE</i> ... <i>END IF</i>
  <i>FOR</i> i = 1 <i>TO</i> 10 <i>STEP</i> 2 ... <i>NEXT</i> i
  <i>DO</i> ... <i>LOOP UNTIL</i> x = 0       <i>WHILE</i> x < 9 ... <i>WEND</i>
  <i>SELECT CASE</i> k$ / <i>CASE</i> "a", "b" / <i>CASE IS</i> > 3 / <i>CASE ELSE</i> / <i>END SELECT</i>
  <i>GOTO</i> label   <i>GOSUB</i> label ... <i>RETURN</i>   <i>EXIT FOR</i>  <i>EXIT DO</i>  <i>END</i>

<b>SUBs and FUNCTIONs</b>
  <i>SUB</i> Hello (who$) ... <i>END SUB</i>          call it with:  Hello "Migs"
  <i>FUNCTION</i> Twice (n) : Twice = n * 2 : <i>END FUNCTION</i>

<b>Graphics</b>   (start with <i>SCREEN 13</i>: 320 x 200, 256 colours; or SCREEN 12: 640 x 480)
  <i>PSET</i> (x, y), c         <i>LINE</i> (x1, y1)-(x2, y2), c, BF    (B = box, BF = filled)
  <i>CIRCLE</i> (x, y), r, c    <i>PAINT</i> (x, y), c, border    <i>POINT</i>(x, y) reads a pixel
  <i>WAIT</i> &H3DA, 8          waits for the next frame (smooth animation)

<b>Sound</b>
  <i>SOUND</i> 440, 18        a note: frequency, then length (18 is about a second)
  <i>PLAY</i> "T120 O4 L8 CDEFG>C"    notes A-G, # sharp, O octave, L length, T tempo, P rest
  <i>BEEP</i>

<b>Maths and text</b>
  ABS INT FIX SGN SQR SIN COS TAN ATN EXP LOG RND TIMER  \\ (whole divide)  MOD  ^
  LEN LEFT$ RIGHT$ MID$ INSTR UCASE$ LCASE$ LTRIM$ RTRIM$ STR$ VAL CHR$ ASC
  SPACE$ STRING$ HEX$  <i>DATA</i> / <i>READ</i> / <i>RESTORE</i>  <i>SWAP</i> a, b  <i>SLEEP</i> [secs]  <i>RANDOMIZE TIMER</i>`;
