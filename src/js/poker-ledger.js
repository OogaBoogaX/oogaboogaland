// Station 21's ledger. The U.S. federal budget every car of The Sovereign reads, in billions of dollars, and the
// ten-year sum its last car runs. Refresh the year below each October, when Treasury closes the books.
(() => {
  "use strict";
  const BL=window.BL;
  // Fiscal 2026, by budget function. Medicare is net of premiums. Everything else is what remains of the total.
  const receipts=5403.3,outlays=7395.8,debt=32425;
  const lines=[
    {id:"security",name:"Social Security",amount:1667.1},{id:"medicare",name:"Medicare",amount:1072.6},
    {id:"interest",name:"Interest",amount:1051.8},{id:"health",name:"Other health",amount:1025.6},
    {id:"military",name:"Military",amount:965.2},{id:"income",name:"Income support",amount:694.2},
    {id:"veterans",name:"Veterans",amount:416.2}
  ];
  lines.push({id:"rest",name:"Everything else",amount:outlays-lines.reduce((sum,l)=>sum+l.amount,0)});
  const sources=[
    {title:"Treasury · Fiscal 2026 results",url:"https://fiscaldata.treasury.gov/datasets/monthly-treasury-statement/",date:"30 September 2026"},
    {title:"Treasury · Debt to the penny",url:"https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/",date:"30 September 2026"},
    {title:"Treasury · Statement of the public debt",url:"https://fiscaldata.treasury.gov/datasets/monthly-statement-public-debt/",date:"30 September 2026"},
    {title:"Treasury · Average interest rates",url:"https://fiscaldata.treasury.gov/datasets/average-interest-rates-treasury-securities/",date:"30 September 2026"},
    {title:"CBO · Budget outlook, 2026 to 2036",url:"https://www.cbo.gov/publication/61882",date:"February 2026"},
    {title:"CBO · If interest rates were higher",url:"https://www.cbo.gov/publication/62809",date:"October 2026"},
    {title:"Congressional Research Service · Social Security’s 2026 report",url:"https://www.congress.gov/crs-product/IF13256",date:"June 2026"},
    {title:"Congressional Research Service · Social Security’s funding shortfall",url:"https://www.congress.gov/crs-product/IF10522",date:"June 2026"},
    {title:"Congressional Record · Covered workers and beneficiaries",url:"https://www.congress.gov/crec/2003/03/19/CREC-2003-03-19-pt1-PgS3913-6.pdf",date:"19 March 2003"},
    {title:"Medicare Trustees · Annual report",url:"https://www.cms.gov/oact/tr/2026",date:"9 June 2026"},
    {title:"White House budget office · Receipts by source, table 2.1",url:"https://www.whitehouse.gov/omb/information-resources/budget/historical-tables/",date:"April 2026"},
    {title:"Treasury · Budget results for fiscal 2023",url:"https://home.treasury.gov/news/press-releases/jy1829",date:"20 October 2023"},
    {title:"Federal Reserve · Statement",url:"https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",date:"9 December 2026"},
    {title:"Treasury · Auction results",url:"https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/",date:"October 2025 to September 2026"},
    {title:"Pew Research Center · Spending bills on time",url:"https://www.pewresearch.org/short-reads/2025/10/01/congress-has-long-struggled-to-pass-spending-bills-on-time/",date:"1 October 2025"},
    {title:"White House budget office · Surpluses and deficits, table 1.1",url:"https://www.whitehouse.gov/omb/information-resources/budget/historical-tables/",date:"April 2026"},
    {title:"Lyn Alden · Why nothing stops this fiscal train",url:"https://www.lynalden.com/september-2024-newsletter/",date:"8 September 2024"},
    {title:"Bureau of Labor Statistics · Consumer prices, all items",url:"https://data.bls.gov/timeseries/CUUR0000SA0",date:"November 2026"},
    {title:"Bitcoin Core · The halving interval and block spacing",url:"https://github.com/bitcoin/bitcoin/blob/master/src/kernel/chainparams.cpp",date:"December 2026"}
  ];
  sources.push(
    {title:"Lyn Alden · Tighter fiscal, looser monetary",url:"https://www.lynalden.com/august-2025-newsletter/",date:"24 August 2025"},
    {title:"CBO · Options for reducing the deficit, 2027 to 2036",url:"https://www.cbo.gov/publication/62259",date:"10 December 2026"},
    {title:"House Resolution 981 · A 3% deficit target",url:"https://www.congress.gov/119/bills/hres981/BILLS-119hres981ih.htm",date:"7 January 2026"},
    {title:"Committee for a Responsible Federal Budget · Getting to 3%",url:"https://www.crfb.org/project/getting-3",date:"2026"});
  // Days to pour an amount in billions at $1 million a second.
  const days=bn=>bn*1000/86400;
  // The economy's size, from Treasury's and CBO's shares of it: this year, then as CBO projects 2036.
  const economy=32500,economy2036=46700;
  // Yearly growth of receipts and of spending apart from interest, the rate on new loans, and the share of the debt
  // that takes it each year. Fitted together to CBO's published path; the unit tier holds every target within 5%.
  const GROWTH={receipts:.0438,spending:.0382},NEW_RATE=.0375,ROLL=.25;
  const interest=lines[2].amount;
  // Debt held by the public at the end of the fiscal year. The last stop is CBO's projection.
  const stops=[[2001,3339.3],[2008,5808.7],[2020,21019],[2026,debt],[2036,56152.4]];
  // The borrowing that keeps the debt the same size beside an economy growing as CBO projects.
  const hold=debt*((economy2036/economy)**.1-1);
  // The average rate on marketable debt each September since 2001.
  const rates=[5.82,4.629,3.822,3.71,4.239,4.868,4.904,3.665,2.584,2.401,2.326,2.103,1.981,2.037,2.043,1.996,2.094,2.365,2.436,1.635,1.47,1.994,3.016,3.392,3.406,3.518];
  // Notes and bonds outstanding when the year closed, those falling due in each of the next five fiscal years with the
  // average rate they pay, and the average rate on the notes sold from July to September 2026.
  const notes={owed:21832.5,renewal:4.471,
    due:[[2946.2,2.983],[3397.7,3.109],[2570.7,3.37],[1772.9,3.285],[2027.3,3.283]]};
  // What renewing the same loans at that rate adds to a year's interest, if rates stay where they are.
  const rolled=years=>{
    let extra=0;
    for(let i=0;i<years && i<notes.due.length;i++)extra+=notes.due[i][0]*(notes.renewal-notes.due[i][1])/100;
    return extra;
  };
  // Social Security: workers paying in for each person drawing benefits, and the fund as 2026 opened. Once it is empty
  // the money coming in covers `covers` of the benefits. The other two are what either change would have to be today to
  // last 75 years: points on the 12.4% payroll tax, or a share off every benefit. `payroll` is the pay that tax falls on.
  const security={workers:[[1960,5.1],[1970,3.7],[1980,3.2],[1990,3.4],[2002,3.3],[2026,2.6],[2034,2.4]],
    fund:2561.3,covers:.83,rate:12.4,points:4.25,share:.252,payroll:11043,
    raise:()=>security.payroll*security.points/100,trim:()=>lines[0].amount*security.share,wait:()=>lines[0].amount*(1-security.covers)};
  // Medicare each calendar year: the whole bill, premiums included, and the millions of people enrolled.
  const medicare=[[2025,1210.1,69.289],[2026,1328.9,70.743],[2027,1440.9,72.322],[2028,1567.1,74.026],[2035,2543.1,80.632]];
  // The whole percentage off every patient’s price that holds a year’s bill at the first one’s.
  const flat=i=>Math.ceil(100*(1-medicare[0][1]/medicare[i][1]));
  // Individual income tax: fiscal 2026, and either side of the fall in 2023.
  const incomeTax={amount:2845.5,before:2632.1,after:2176.5};
  // What another fall that size takes, with every rate already raised by a fraction.
  const slump=tax=>incomeTax.amount*(1+tax)*(1-incomeTax.after/incomeTax.before);
  // The Fed's target range, in percent.
  const fed=[4,4.25];
  // Every auction of the fiscal year: the bids, what was sold, and the fewest dollars bid for one sold at any of them.
  // `price` is what a bill paying $100 in a year fetched at the year's last sale of them, on 29 September.
  const auctions={count:436,bid:91034.6,sold:32891.9,least:2.21,price:95.551};
  // What a buyer earns on such a bill, in percent, and what renewing the coming year's notes at that rate adds to it.
  const yieldAt=price=>100*(100/price-1),renewAt=rate=>notes.due[0][0]*(rate-notes.due[0][1])/100;
  // Budget years since 1977 when every spending bill was law on time, and the last run of surpluses.
  const congress={years:50,onTime:[1977,1989,1995,1997],surpluses:[[1998,69.27],[1999,125.61],[2000,236.241],[2001,128.236]]};
  // The consumer price index in November 2016 and November 2026, and what $100 still buys after ten years of rises.
  const prices={then:241.353,now:336.04,buys:rate=>100/(1+rate/100)**10,kept:()=>100*prices.then/prices.now};
  // $100bn tokens. Whole ones first, then the largest remainders, so the lines always make the total.
  const tokens=()=>{
    const total=Math.round(outlays/100),taxes=Math.round(receipts/100);
    const parts=lines.map(l=>Math.floor(l.amount/100));
    const order=lines.map((_,i)=>i).sort((a,b)=>lines[b].amount%100-lines[a].amount%100);
    for(let i=0,left=total-parts.reduce((sum,n)=>sum+n,0);i<left;i++)parts[order[i]]++;
    return {receipts:taxes,outlays:total,borrowed:total-taxes,lines:parts};
  };
  // Ten years of one fix, held throughout: taxes up by a fraction, spending cut by an amount a year, rates moved by
  // points, a yearly cut that starts by itself when Social Security’s fund runs out in 2034, or spending growing at
  // another pace. With `balance` no year may borrow, and `short` counts the years that had to go without. It leaves out
  // what the fix does to the economy. `path` takes the debt at the end of each year.
  const decade=({tax=0,cut=0,rates=0,late=0,growth=GROWTH.spending,balance=false,path=null})=>{
    let income=receipts*(1+tax),spend=Math.max(0,outlays-interest-cut),owed=debt,rate=interest/32000;
    let borrowed=0,bill=0,gap=0,short=0;
    for(let year=0;year<10;year++){
      rate+=(NEW_RATE+rates/100-rate)*ROLL;
      income*=1+GROWTH.receipts;spend*=1+growth;late*=1+growth;
      if(year===7)spend=Math.max(0,spend-late);
      bill=rate*(owed+(balance?0:.5*Math.max(0,owed && spend-income)));
      gap=spend+bill-income;
      if(balance && gap>0){gap=0;short++;}
      borrowed+=gap;owed=Math.max(0,owed+gap);
      if(path)path[year]=owed;
    }
    const share=owed/economy2036;
    // Stopped is no new borrowing by the tenth year. Held is a debt no larger beside the economy than today's.
    return {borrowed,deficit:gap,interest:bill,receipts:income,outlays:income+gap,debt:owed,share,short,
      mark:gap<=0?"stopped":share<=debt/economy?"held":"rolling"};
  };
  BL.pokerLedger={year:2026,closed:"30 September 2026",receipts,outlays,deficit:outlays-receipts,debt,economy,stops,hold,rates,notes,lines,sources,security,medicare,flat,incomeTax,slump,fed,auctions,yieldAt,renewAt,congress,prices,tokens,rolled,days,decade};
})();
