/**
 * Public barrel exports for the Meraki Genesis Forge ∞ / Gemmai Co-Sim
 * FMI 3.0 + FMI-LS-WASM NeuralFMU subsystem.
 */

export * from './types';
export {
  encodeSafetensors,
  decodeSafetensors,
  validateNeuralResidualSafetensors,
  createZeroInitNeuralResidualSafetensors,
  createSyntheticFrictionResidualSafetensors,
} from './safetensorsCodec';
export { FmuWasmInstance, createDualTraceRunner } from './wasmRuntime';
export {
  PREBUILT_MERAKI_NEURAL_COSIM_WASM_BASE64,
  getPrebuiltKernelBytes,
  isPlaceholderKernelBytes,
} from './kernel/prebuiltKernelBytes';
export {
  MERAKI_FMU_UUID_NAMESPACE,
  sanitizeModelIdentifier,
  generateDeterministicUuidV5,
  deriveInstantiationToken,
  buildCanonicalModelVariables,
  buildFmi3ModelDescriptionXml,
  buildFmiLsWasmManifestXml,
  parseAndValidateModelDescriptionXml,
  validateFmiLsWasmManifestXml,
} from './xmlSchemaBuilder';
export {
  FMU_MANIFEST_ARCHIVE_PATH,
  FMU_MODEL_DESCRIPTION_PATH,
  FMU_RECIPE_RESOURCE_PATH,
  FMU_PHYSICS_PARAMS_PATH,
  FMU_NEURAL_RESIDUAL_PATH,
  FMU_PHYSICS_PRESETS,
  type FmuPhysicsPresetDescriptor,
  buildMinimalValidGlbBytes,
  derivePhysicsParamsFromRecipe,
  validateFmuZipEntryPaths,
  packageFmuArchive,
  unpackAndValidateFmuArchive,
} from './fmuPackager';
export {
  FmuTraceRingBuffer,
  createEmptyTraceRingSummary,
  type FmuTraceRingSummary,
} from './traceRingBuffer';
export {
  GEMMAI_FMU_TELEMETRY_EXPORT_SCHEMA,
  FMU_TELEMETRY_CSV_COLUMNS,
  deriveFmuDofDescriptors,
  deriveFmuArchiveDofDescriptors,
  resolveFmiVariablePhysicalUnit,
  formatFmiPinDisplayLabel,
  buildFmuTraceTelemetryPayload,
  formatFmuTraceRingJson,
  formatFmuTraceRingCsv,
  type FmuDofDescriptor,
  type FmuTelemetryExportSample,
  type FmuTelemetryExportOptions,
  type FmuTelemetryExportPayload,
} from './telemetryDiagnostics';
export {
  SAFE_FMU_FILENAME_REGEX,
  GEMMAI_TRAINED_FMU_CATALOG,
  CANONICAL_TRAINED_FMU_BY_FILENAME,
  CANONICAL_TRAINED_FMU_FILENAMES,
  isSafeFmuFilename,
  hasPathTraversalTokens,
  type TrainedFmuCategory,
  type CanonicalTrainedFmuSpec,
  type TrainedFmuPresetMeta,
} from './trainedPresets';
export { verifyFmuRoundtrip } from './verifyFmuRoundtrip';
export {
  packageGlbAndRecipeAsFmu,
  exportAssetAsFmu,
  type ExportFmuOptions,
  type ExportFmuSummary,
} from './fmuExporter';
