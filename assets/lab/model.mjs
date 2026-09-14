// BL-01 is a fictional digital board model, not an emulator of a vendor device.
// Measurements are deterministic settled nominal values. The sequencer handles
// rail ordering and POR internally; transients/noise are intentionally out of scope.
export const COMMANDS = ['help', 'files', 'status', 'flash mcu controller.bin', 'program fpga logic.bit', 'measure TP1', 'measure TP2', 'measure TP3', 'measure TP4', 'measure TP5', 'measure TP6', 'gpio read PB7', 'gpio read PB8', 'gpio read PA5', 'gpio write PB7 high', 'gpio write PB7 low', 'gpio write PA5 high', 'gpio write PA5 low', 'startup show', 'startup set PB7 high', 'startup set PB7 low', 'reboot mcu', 'test link', 'test regression', 'clear'];
export function createBoard() {
  return {mcu:false, enabled:false, configured:false, link:false, verified:false, startup:false, led:false, failure:false, evidence:[], tests:0, hints:0};
}
export function runCommand(s, raw) {
  const c = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  const result = (text, kind='info') => ({text,kind});
  const record = text => { if (!s.evidence.includes(text)) s.evidence.push(text); };
  const power = high => { s.enabled=high; s.verified=false; s.link=false; if(!high) s.configured=false; };
  if(c==='help') return result('files · status · flash mcu <file> · program fpga <file>\nmeasure <TP1…TP6> · gpio read <pin> · gpio write <pin> <high|low>\nstartup show · startup set PB7 <high|low> · reboot mcu\ntest link · test regression · clear\nOpen Commands for syntax and Schematic for the board connections.');
  if(c==='files') return result('Prebuilt simulation fixtures (no upload or download):\ncontroller.bin — BL-01 MCU monitor v1.0; verified fixture\nlogic.bit — BL-01 FPGA SPI echo design v1.0; verified fixture\nThe images are valid. Board prerequisites still apply.');
  if(c==='status') return result(`MCU: ${s.mcu?'monitor running':'not programmed'}\nFPGA: ${s.configured?'configured; DONE=1':'not configured; DONE=0'}\nLink: ${s.link?'verified':'not verified'}\nRegression: ${s.verified?'passed':'not verified'}\nAll values are simulated. Use measurements to investigate.`);
  if(c==='flash mcu controller.bin') {
    s.mcu=true; power(false); power(s.startup);
    record('MCU image flashed and verified.');
    return result('MCU flash and verify complete. Monitor ready.\nBoot policy applied. The FPGA image is available via files.','ok');
  }
  if(c.startsWith('flash ')) return result('No matching target/image. Use: flash mcu controller.bin','error');
  if(c==='program fpga logic.bit') {
    s.tests++;
    if(!s.mcu) return result('MCU monitor unavailable. Program controller.bin first.','error');
    if(!s.enabled) {
      s.failure=true; s.configured=false; s.link=false; s.verified=false;
      record('FPGA configuration failed: CONFIG_NOT_READY; DONE=0.');
      return result('CONFIG_NOT_READY: configuration handshake unavailable. DONE=0.\nImage integrity check passed. Inspect board prerequisites.','error');
    }
    s.configured=true; s.link=false; s.verified=false;
    record('FPGA image configured with valid supplies; DONE=1.');
    return result('Configuration complete. Image CRC verified; DONE=1.\nThe SPI echo design is ready for a link test.','ok');
  }
  if(c.startsWith('program ')) return result('No matching target/image. Use: program fpga logic.bit','error');
  if(c.startsWith('measure ')) {
    const point=c.split(' ')[1]?.toUpperCase();
    const measurements={TP1:['MCU_3V3',3.3],TP2:['FPGA_CORE',s.enabled?1.2:0],TP3:['FPGA_AUX',s.enabled?1.8:0],TP4:['FPGA_IO',s.enabled?3.3:0],TP5:['SEQ_EN',s.enabled?3.3:0],TP6:['GND',0]};
    if(c.split(' ').length!==2 || !measurements[point]) return result('Unknown test point. Choose TP1…TP6 from Schematic.','error');
    s.tests++;
    const [name,value]=measurements[point];
    const text=`${point} / ${name}: ${value.toFixed(3)} V (settled simulated sample)`;
    record(text); return result(text);
  }
  if(c.startsWith('gpio ') || c.startsWith('startup ') || c==='reboot mcu' || c.startsWith('test ')) {
    if(!s.mcu) return result('MCU monitor unavailable. Flash the MCU first.','error');
  }
  if(/^gpio read (pb7|pb8|pa5)$/.test(c)) {
    const pin=c.split(' ')[2].toUpperCase();
    const val=pin==='PA5'?s.led:s.enabled;
    const desc=pin==='PB8'?'input / PGOOD':pin==='PB7'?'output / SEQ_EN':'output / user LED';
    const text=`${pin}: ${val?'HIGH':'LOW'} · ${desc}`; record(text); return result(text);
  }
  if(/^gpio write (pb7|pa5) (high|low)$/.test(c)) {
    const [, ,pin,level]=c.split(' '); const high=level==='high';
    if(pin==='pb7') power(high); else s.led=high;
    return result(`${pin.toUpperCase()} driven ${level.toUpperCase()}.`+(pin==='pb7'?(high?'\nSequencer advanced through its 20 ms startup interval (simulated).\nRead test points and PGOOD to verify.':'\nFPGA supplies off. Volatile configuration lost.'):'')+'\nRuntime writes do not change the boot policy.');
  }
  if(c.startsWith('gpio ')) return result('Use gpio read <PB7|PB8|PA5> or gpio write <PB7|PA5> <high|low>.\nPB8 is a read-only power-good input. Other pins are not exposed.','error');
  if(c==='startup show') return result(`Nonvolatile BL-01 boot policy: PB7=${s.startup?'HIGH':'LOW'}.\nApplied by the MCU monitor at boot. Runtime level may differ.`);
  if(/^startup set pb7 (high|low)$/.test(c)) {
    s.startup=c.endsWith('high'); s.verified=false;
    record(`Boot policy saved: PB7=${s.startup?'HIGH':'LOW'}.`);
    return result('Boot policy saved and read back. Takes effect on next MCU boot.\nThis is simulated monitor configuration, not a firmware recompilation.','ok');
  }
  if(c.startsWith('startup ')) return result('Use startup show or startup set PB7 <high|low>.','error');
  if(c==='reboot mcu') {
    power(false); power(s.startup);
    return result('MCU rebooted; FPGA domain cycled. Saved boot policy applied.\nFPGA configuration is volatile: reprogram it before testing the link.');
  }
  if(c==='test link') {
    s.tests++;
    if(!s.enabled || !s.configured) return result('SPI transfer blocked: FPGA is not configured and ready.','error');
    s.link=true; record('SPI link: 256/256 deterministic echo frames matched at 1 MHz.');
    return result('SPI echo: 256/256 frames matched at 1 MHz; 0 mismatches.','ok');
  }
  if(c==='test regression') {
    s.tests++;
    if(!s.link) return result('Verify the configured board with test link before regression.','error');
    power(false); power(s.startup);
    if(!s.enabled) {
      s.failure=true; record('Reboot regression failed: saved boot policy leaves supplies disabled.');
      return result('Regression rebooted the MCU. FPGA readiness failed; DONE=0.\nThe runtime change did not survive reboot. Inspect startup show.','error');
    }
    s.configured=true; s.link=true;
    const evidence = s.evidence.some(e=>e.startsWith('TP2 / FPGA_CORE: 0.000')) && s.evidence.some(e=>e==='PB7: LOW · output / SEQ_EN');
    if(!evidence) return result('Hardware checks passed: reboot, configuration, 256 SPI frames.\nDiagnosis evidence incomplete. Capture the disabled core rail (TP2) and enable pin (PB7) to establish cause, then restore and reverify.','info');
    s.verified=true; record('Reboot → power-good → configuration → SPI regression passed.');
    return result('VALIDATION COMPLETE\nRoot cause: boot policy left PB7/SEQ_EN low; FPGA supplies stayed off.\nEvidence: disabled core rail + low enable pin.\nFix: saved enable policy.\nPASS: MCU reboot, sequenced supplies, FPGA configuration and 256 SPI frames.\nThis verifies the modeled checks, not full hardware qualification.','ok');
  }
  if(c==='clear') return result('','clear');
  return result('Command not recognized. Type help or open Commands.\nOnly this simulated board CLI is supported; no system commands run.','error');
}
