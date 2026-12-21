function FeaturePlaceholder({ title }) {
  return (
    <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 md:p-12">
      <p className="text-sm font-medium text-indigo-600">Coming in a later phase</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
        {title}
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
        This area is part of the VendorVault foundation and will be implemented
        in a later development phase.
      </p>
    </section>
  )
}

export default FeaturePlaceholder
