/**
 * Pure, deterministic, zero-eval Calculator Engine (Standard + Scientific + Tape)
 * Drives the 3D Desk / Scientific / Printing Adding Machine LCD, VFD, paper receipt tape,
 * and InteractiveAssetHud Keypad.
 */

export type CalcBinaryOp = '+' | '-' | '×' | '÷';

export type CalcKeyId =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '00'
  | '.'
  | '+'
  | '-'
  | '×'
  | '÷'
  | '='
  | 'AC'
  | 'CE'
  | 'BKSP'
  | '±'
  | '%'
  | '√'
  | 'x²'
  | '1/x'
  | 'π'
  | 'sin'
  | 'cos'
  | 'tan'
  | 'log'
  | 'MC'
  | 'MR'
  | 'M+'
  | 'M-';

export interface CalculatorState {
  display: string;
  expressionLine: string;
  accumulator: number | null;
  pendingOp: CalcBinaryOp | null;
  waitingForOperand: boolean;
  memory: number;
  error: boolean;
  lastKey: CalcKeyId | null;
  tapeLines: string[];
  degMode: boolean;
}

export function createInitialCalculatorState(initialValue = '0'): CalculatorState {
  return {
    display: initialValue,
    expressionLine: '',
    accumulator: null,
    pendingOp: null,
    waitingForOperand: true,
    memory: 0,
    error: false,
    lastKey: null,
    tapeLines: ['MERAKI CALC READY'],
    degMode: true,
  };
}

export function formatCalculatorNumber(n: number, maxChars = 12): string {
  if (!Number.isFinite(n)) return 'ERR';
  if (Object.is(n, -0) || Math.abs(n) < 1e-13) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e11 || (abs > 0 && abs < 1e-7)) {
    return n.toExponential(5).replace(/\.?0+e/, 'e');
  }
  const rounded = Number(n.toPrecision(10));
  let str = String(rounded);
  if (str.length > maxChars) {
    str = rounded.toPrecision(Math.max(4, maxChars - 4));
  }
  if (str.includes('.') && !str.includes('e')) {
    str = str.replace(/\.?0+$/, '');
  }
  return str;
}

function applyBinaryOp(a: number, b: number, op: CalcBinaryOp): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return b === 0 ? Number.NaN : a / b;
  }
}

function pushTape(tape: string[], line: string): string[] {
  const next = [...tape, line];
  return next.slice(-10);
}

export function stepCalculatorState(prev: CalculatorState, key: CalcKeyId): CalculatorState {
  if (key === 'AC') {
    return {
      ...createInitialCalculatorState('0'),
      memory: prev.memory,
      tapeLines: pushTape(prev.tapeLines, '--- CLEAR ---'),
      lastKey: 'AC',
      degMode: prev.degMode,
    };
  }

  if (prev.error) {
    if (key === 'CE' || key === 'BKSP') {
      return {
        ...prev,
        display: '0',
        expressionLine: '',
        accumulator: null,
        pendingOp: null,
        waitingForOperand: true,
        error: false,
        lastKey: key,
      };
    }
    // Typing a digit recovers cleanly from Error
    if (/^[0-9]$/.test(key) || key === '00' || key === '.' || key === 'π') {
      const recovered = createInitialCalculatorState('0');
      recovered.memory = prev.memory;
      recovered.tapeLines = prev.tapeLines;
      recovered.degMode = prev.degMode;
      return stepCalculatorState(recovered, key);
    }
    return { ...prev, lastKey: key };
  }

  if (key === 'CE') {
    return {
      ...prev,
      display: '0',
      waitingForOperand: true,
      lastKey: 'CE',
    };
  }

  if (key === 'BKSP') {
    if (prev.waitingForOperand) return { ...prev, lastKey: 'BKSP' };
    const trimmed = prev.display.length > 1 ? prev.display.slice(0, -1) : '0';
    return {
      ...prev,
      display: trimmed === '-' ? '0' : trimmed,
      lastKey: 'BKSP',
    };
  }

  // Digits & decimal point
  if (/^[0-9]$/.test(key) || key === '00') {
    const append = key;
    if (prev.waitingForOperand || prev.display === '0') {
      const nextVal = append === '00' ? '0' : append;
      return {
        ...prev,
        display: nextVal,
        waitingForOperand: false,
        lastKey: key,
      };
    }
    if (prev.display.replace('-', '').replace('.', '').length >= 12) {
      return { ...prev, lastKey: key };
    }
    return {
      ...prev,
      display: prev.display + append,
      waitingForOperand: false,
      lastKey: key,
    };
  }

  if (key === '.') {
    if (prev.waitingForOperand) {
      return {
        ...prev,
        display: '0.',
        waitingForOperand: false,
        lastKey: '.',
      };
    }
    if (prev.display.includes('.')) return { ...prev, lastKey: '.' };
    return {
      ...prev,
      display: prev.display + '.',
      waitingForOperand: false,
      lastKey: '.',
    };
  }

  const currentVal = Number(prev.display);

  // Constants
  if (key === 'π') {
    return {
      ...prev,
      display: formatCalculatorNumber(Math.PI),
      waitingForOperand: false,
      lastKey: 'π',
    };
  }

  // Memory operations
  if (key === 'MC') return { ...prev, memory: 0, lastKey: 'MC' };
  if (key === 'MR') {
    return {
      ...prev,
      display: formatCalculatorNumber(prev.memory),
      waitingForOperand: true,
      lastKey: 'MR',
    };
  }
  if (key === 'M+') {
    const mem = prev.memory + currentVal;
    return {
      ...prev,
      memory: mem,
      waitingForOperand: true,
      tapeLines: pushTape(prev.tapeLines, `M+ ${formatCalculatorNumber(currentVal)}`),
      lastKey: 'M+',
    };
  }
  if (key === 'M-') {
    const mem = prev.memory - currentVal;
    return {
      ...prev,
      memory: mem,
      waitingForOperand: true,
      tapeLines: pushTape(prev.tapeLines, `M- ${formatCalculatorNumber(currentVal)}`),
      lastKey: 'M-',
    };
  }

  // Unary operations
  if (key === '±') {
    const next = -currentVal;
    return { ...prev, display: formatCalculatorNumber(next), lastKey: '±' };
  }
  if (key === '%') {
    const next =
      prev.accumulator !== null && (prev.pendingOp === '+' || prev.pendingOp === '-')
        ? (prev.accumulator * currentVal) / 100
        : currentVal / 100;
    return {
      ...prev,
      display: formatCalculatorNumber(next),
      waitingForOperand: false,
      lastKey: '%',
    };
  }
  if (key === '√' || key === 'x²' || key === '1/x' || key === 'sin' || key === 'cos' || key === 'tan' || key === 'log') {
    const rad = prev.degMode ? (currentVal * Math.PI) / 180 : currentVal;
    let res = Number.NaN;
    if (key === '√') res = currentVal < 0 ? Number.NaN : Math.sqrt(currentVal);
    else if (key === 'x²') res = currentVal * currentVal;
    else if (key === '1/x') res = currentVal === 0 ? Number.NaN : 1 / currentVal;
    else if (key === 'sin') res = Math.sin(rad);
    else if (key === 'cos') res = Math.cos(rad);
    else if (key === 'tan') res = Math.abs(Math.cos(rad)) < 1e-12 ? Number.NaN : Math.tan(rad);
    else if (key === 'log') res = currentVal <= 0 ? Number.NaN : Math.log10(currentVal);

    if (!Number.isFinite(res)) {
      return {
        ...prev,
        display: 'ERR',
        expressionLine: `${key}(${formatCalculatorNumber(currentVal)})`,
        error: true,
        waitingForOperand: true,
        lastKey: key,
      };
    }
    const fmt = formatCalculatorNumber(res);
    return {
      ...prev,
      display: fmt,
      expressionLine: `${key}(${formatCalculatorNumber(currentVal)})`,
      waitingForOperand: true,
      tapeLines: pushTape(prev.tapeLines, `${key}(${formatCalculatorNumber(currentVal)}) = ${fmt}`),
      lastKey: key,
    };
  }

  // Binary operators (+, -, ×, ÷)
  if (key === '+' || key === '-' || key === '×' || key === '÷') {
    if (prev.accumulator === null) {
      return {
        ...prev,
        accumulator: currentVal,
        pendingOp: key,
        expressionLine: `${formatCalculatorNumber(currentVal)} ${key}`,
        waitingForOperand: true,
        lastKey: key,
      };
    }
    if (prev.waitingForOperand && prev.pendingOp) {
      return {
        ...prev,
        pendingOp: key,
        expressionLine: `${formatCalculatorNumber(prev.accumulator)} ${key}`,
        lastKey: key,
      };
    }
    const result = prev.pendingOp ? applyBinaryOp(prev.accumulator, currentVal, prev.pendingOp) : currentVal;
    if (!Number.isFinite(result)) {
      return {
        ...prev,
        display: 'ERR',
        expressionLine: `${formatCalculatorNumber(prev.accumulator)} ${prev.pendingOp ?? ''} ${formatCalculatorNumber(currentVal)}`,
        accumulator: null,
        pendingOp: null,
        error: true,
        waitingForOperand: true,
        lastKey: key,
      };
    }
    const fmt = formatCalculatorNumber(result);
    return {
      ...prev,
      display: fmt,
      accumulator: result,
      pendingOp: key,
      expressionLine: `${fmt} ${key}`,
      waitingForOperand: true,
      tapeLines: pushTape(
        prev.tapeLines,
        `${formatCalculatorNumber(prev.accumulator)} ${prev.pendingOp ?? ''} ${formatCalculatorNumber(currentVal)} = ${fmt}`,
      ),
      lastKey: key,
    };
  }

  // Equals (=)
  if (key === '=') {
    if (prev.accumulator === null || prev.pendingOp === null) {
      return {
        ...prev,
        expressionLine: `${formatCalculatorNumber(currentVal)} =`,
        waitingForOperand: true,
        lastKey: '=',
      };
    }
    const result = applyBinaryOp(prev.accumulator, currentVal, prev.pendingOp);
    const expr = `${formatCalculatorNumber(prev.accumulator)} ${prev.pendingOp} ${formatCalculatorNumber(currentVal)}`;
    if (!Number.isFinite(result)) {
      return {
        ...prev,
        display: 'ERR',
        expressionLine: `${expr} =`,
        accumulator: null,
        pendingOp: null,
        error: true,
        waitingForOperand: true,
        tapeLines: pushTape(prev.tapeLines, `${expr} = ERR`),
        lastKey: '=',
      };
    }
    const fmt = formatCalculatorNumber(result);
    return {
      ...prev,
      display: fmt,
      expressionLine: `${expr} =`,
      accumulator: null,
      pendingOp: null,
      waitingForOperand: true,
      tapeLines: pushTape(prev.tapeLines, `${expr} = ${fmt}`),
      lastKey: '=',
    };
  }

  return prev;
}

export function mapKeyboardKeyToCalcKey(rawKey: string): CalcKeyId | null {
  if (/^[0-9]$/.test(rawKey)) return rawKey as CalcKeyId;
  switch (rawKey) {
    case '.':
      return '.';
    case '+':
      return '+';
    case '-':
      return '-';
    case '*':
    case 'x':
    case 'X':
      return '×';
    case '/':
      return '÷';
    case 'Enter':
    case '=':
      return '=';
    case 'Backspace':
      return 'BKSP';
    case 'Escape':
    case 'c':
    case 'C':
      return 'AC';
    case '%':
      return '%';
    default:
      return null;
  }
}
