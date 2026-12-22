import { createPath } from 'history'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { BrowserRouter, StaticRouter, useLocation } from 'react-router'
import { proxy } from 'valtio'
import { RouteContext, useRouteContext } from '@fastify/react/client'
import layouts from '$app/layouts.js'
import { waitFetch, waitResource } from '$app/resource.js'

export const isServer = import.meta.env.SSR
export const Router = isServer ? StaticRouter : BrowserRouter

let serverActionCounter = 0

export function createServerAction(name) {
  return `/-/action/${name ?? serverActionCounter++}`
}

export function useServerAction(action, options = {}) {
  if (import.meta.env.SSR) {
    const { req, server } = useRouteContext()
    req.route.actionData[action] = waitFetch(`${server.serverURL}${action}`, options, req.fetchMap)
    return req.route.actionData[action]
  }
  const { actionData } = useRouteContext()
  if (actionData[action]) {
    return actionData[action]
  }
  actionData[action] = waitFetch(action, options)
  return actionData[action]
}

export function AppRoute({ ctxHydration, ctx, children }) {
  // If running on the server, assume all data
  // functions have already ran through the preHandler hook
  if (isServer) {
    const Layout = layouts[ctxHydration.layout ?? 'default']
    return (
      <RouteContext.Provider
        value={{
          ...ctx,
          ...ctxHydration,
          state: isServer ? (ctxHydration.state ?? {}) : proxy(ctxHydration.state ?? {}),
        }}
      >
        <Layout>{children}</Layout>
      </RouteContext.Provider>
    )
  }
  const location = useLocation()
  const path = createPath(location)
  const committedRoutes = useRef<WeakMap<
    ReturnType<typeof useLocation>,
    {
      ctx: typeof ctx
      firstRender: boolean
      data: typeof ctx.data
      head: typeof ctx.head
    }
  > | null>(null)
  const previous = committedRoutes.current?.get(location)
  const sameRoute = previous !== undefined && previous.ctx === ctx

  // DevTools can replay this render with an earlier router location. Reuse
  // data for that location object so inspection does not start a new load.
  if (sameRoute) {
    ctx = { ...ctx, data: previous.data, head: previous.head, firstRender: previous.firstRender }
  } else {
    ctx.firstRender = window.route.firstRender
    ctx.data = ctx.firstRender ? window.route.data : undefined
    ctx.head = ctx.firstRender ? window.route.head : undefined
  }

  // When the next route renders client-side,
  // force it to execute all URMA hooks again
  useEffect(() => {
    window.route.firstRender = false
    window.route.actionData = {}
  }, [location])

  // If we have a getData function registered for this route
  if (!sameRoute && !ctx.data && ctx.getData) {
    try {
      const { pathname, search } = location
      // If not, fetch data from the JSON endpoint
      ctx.data = waitFetch(`/-/data${pathname}${search}`)
    } catch (status) {
      // If it's an actual error...
      if (status instanceof Error) {
        ctx.error = status
      }
      // If it's just a promise (suspended state)
      throw status
    }
  }

  // Note that ctx.loader() at this point will resolve the
  // memoized module, so there's barely any overhead

  if (!sameRoute && !ctx.firstRender && ctx.getMeta) {
    const updateMeta = async () => {
      const { getMeta } = await ctx.loader()
      ctx.head = await getMeta(ctx)
      ctxHydration.useHead.push(ctx.head)
    }
    waitResource(path, 'updateMeta', updateMeta)
  }

  if (!sameRoute && !ctx.firstRender && ctx.onEnter) {
    const runOnEnter = async () => {
      const { onEnter } = await ctx.loader()
      const updatedData = await onEnter(ctx)
      if (!ctx.data) {
        ctx.data = {}
      }
      Object.assign(ctx.data, updatedData)
    }
    waitResource(path, 'onEnter', runOnEnter)
  }

  const { data, head, firstRender } = ctx
  useLayoutEffect(() => {
    if (!sameRoute) {
      committedRoutes.current ??= new WeakMap()
      committedRoutes.current.set(location, { ctx, data, head, firstRender })
    }
  })

  const Layout = layouts[ctx.layout ?? 'default']

  return (
    <RouteContext.Provider
      value={{
        ...ctxHydration,
        ...ctx,
        state: isServer ? (ctxHydration.state ?? {}) : proxy(ctxHydration.state ?? {}),
      }}
    >
      <Layout>{children}</Layout>
    </RouteContext.Provider>
  )
}
