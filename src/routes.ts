export type Page='gallery'|'studio'|'new'
export type Route={page:'gallery'|'new'}|{page:'studio';projectId:string}

// Only a saved project can be restored in Studio. A fresh visit to the
// unfinished wizard or a legacy /studio link returns to the Gallery.
export function readRoute({pathname,search}:{pathname:string;search:string},fresh=false):Route{
  if(pathname==='/studio'){
    const projectId=new URLSearchParams(search).get('project')
    if(projectId?.trim())return {page:'studio',projectId}
  }
  if(pathname==='/new'&&!fresh)return {page:'new'}
  return {page:'gallery'}
}

export function routeHref(page:Page,projectId?:string):string{
  if(page==='studio')return projectId?'/studio?'+new URLSearchParams({project:projectId}):'/gallery'
  return '/'+page
}
