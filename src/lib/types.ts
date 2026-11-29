export type SiteKind = 'pet' | 'funeral';
export interface CatalogItem { id:string;name:string;province:string;city:string;district:string;type:string;address:string;categories:string[];services:string[];asOf:string;sources:string[] }
export interface Merchant {
  id:string;name:string;province:string;city:string;district:string;type:string;
  addresses:string[];categories:string[];services:string[];hours:string[];scopes:string[];
  registeredDates:string[];registeredCapitals:string[];sourceEvidence:{site:string;url:string}[];
  asOf:string;qualityFlags:string[];summary:string;
  article:{title:string;lead:string;sections:{heading:string;paragraphs:string[]}[];reviewStatus:string;dataAsOf:string;
    contentPolicy:{skill:string;version:string;framework:string;policyRevision:string;generationMode:'evidence_rules';humanReviewed:false};
    claims:{label:string;value:string;sources:{site:string;url:string}[]}[];
    checks:{hasIdentity:boolean;hasTraceableFacts:boolean;hasDataDate:boolean;hasSpecificChecklist:boolean}};
  relatedProductIds:string[];
}
export interface Manifest {kind:SiteKind;generatedAt:string;asOf:string;counts:{merchants:number;products:number;news:number;relations:number};provinces:{name:string;count:number}[];types:{name:string;count:number}[];sources:{id:string;name:string;count:number}[]}
export interface Product {id:string;name:string;businessIds:string[];parameters:Record<string,string>;prices:string[];sourceUrls:string[];asOf:string}
export interface News {id:string;title:string;categories:string[];sourceUrls:string[];publishedAt:string|null}
