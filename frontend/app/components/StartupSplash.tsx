'use client'

type StartupSplashProps = { stage: 1 | 2 | 3 | 4; gymName?: string; error?: string; onRetry: () => void; hidden: boolean }
const weightForStage = (stage: StartupSplashProps['stage']) => [20, 60, 90, 100][stage - 1]

export function StartupSplash({ stage, gymName = '', error, onRetry, hidden }: StartupSplashProps) {
  const weight = weightForStage(stage)
  const plateCount = stage === 1 ? 1 : stage === 2 ? 2 : stage >= 3 ? 3 : 4
  return <div className={`startupSplash ${hidden ? 'startupSplashHidden' : ''}`} role="status" aria-live="polite" aria-label={error ? 'Application startup failed' : `Loading application, ${weight} kilograms`}>
    <div className="startupInner">
      <div className="startupBrand"><span className="startupMark">△</span>{gymName && <span>{gymName}</span>}<small>ALGIONS</small></div>
      <div className="barbellStage" aria-hidden="true"><div className="barbellGraphic"><span className="barbellBar" /><span className="barbellCollar left" />{Array.from({ length: plateCount }, (_, index) => <span key={index} className={`barbellPlate plate${index + 1}`} />)}<span className="barbellCollar right" /></div></div>
      <div className="startupWeight"><strong>{weight}</strong><span>KG</span></div>
      <p className="startupStatus">{error ? 'We could not prepare your gym portal.' : stage < 4 ? 'Preparing your gym space…' : 'Ready to train.'}</p>
      {error && <div className="startupError"><p>{error}</p><button type="button" onClick={onRetry}>Retry</button></div>}
    </div>
  </div>
}
