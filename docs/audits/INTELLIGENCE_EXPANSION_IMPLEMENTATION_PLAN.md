# Intelligence expansion implementation plan

Reuse the existing bounded collectors, persistence transaction and snapshot schema. Normalize CT names, registration and IP sources alongside DNS/Web. Keep historical names separate from live measurements. Add deterministic rules that consume recorded HTTP evidence, then expose normalized data through the Inspector, 2D graph and JSON Explorer.

The remaining architecture work includes multi-provider discovery, dataset lifecycle, advanced scheduler and independent workspace routes. Completion requires separate behavioral validation of each route and provider.
