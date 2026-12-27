import { joint, type Drawing } from './ideal-truss.js';
import { structure, force, uniform } from './week01-models.js';
import type { Model } from './engine.js';

type Points = Record<string,[number,number]>;
function truss(points:Points, members:string, roller:string, loads:Record<string,number>):Drawing {
    const joints = Object.entries(points).map(([id,[x,y]])=>{
        const node = joint(id,x,y);
        if (id==='A') node.support='pin';
        if (id===roller) node.support='roller';
        node.fy=-(loads[id]??0);
        return node;
    });
    return {kind:'ideal-planar-truss',joints,bars:members.split(' ').map(pair=>[pair[0],pair[1]])};
}

// Fresh objects keep edits to related load cases independent.
export function practiceTrussModel(id:string):Drawing|undefined {
    switch(id) {
        case 'j8': case 'j9':
            return truss({A:[0,0],B:[4,0],C:[8,0],D:[4,3]},'AB BC AD BD DC','C',id==='j8'?{D:12}:{B:12});
        case 't8': case 't9':
            return truss({A:[0,0],B:[4,0],C:[8,0],D:[12,0],E:[4,3],F:[8,3]},
                'AB BC CD AE BE EF BF CF FD','D',{E:id==='t8'?6:12,F:12});
        case 'j1':
            return truss({A:[0,0],B:[4,4],C:[4,1],D:[8,1],E:[8,5],F:[12,0]},
                'AB AC BC DE DF EF CD BE AF','F',{});
        case 't7':
            return truss({A:[0,0],B:[3,4],C:[6,0],D:[9,4],E:[12,0]},
                'AB AC BC CD CE DE BD','E',{B:8,C:12});
        case 't3': case 't5':
            return truss({A:[0,0],B:[4,0],C:[8,0],D:[12,0],E:[4,3],F:[8,id==='t3'?3:5]},
                'AB BC CD AE BE EF BF CF FD','D',{E:12,F:6});
        case 't6':
            return truss({A:[0,0],B:[4,0],C:[8,0],D:[12,0],L:[4,6],K:[8,6],M:[4,3]},
                'AB BC CD AL LM MB MK MC LK KC KD','D',{B:6,C:12});
        case 'j3': case 'j3-loaded':
            return truss({A:[0,0],B:[3,0],C:[6,0],D:[9,0],E:[12,0],F:[3,3],G:[6,3],H:[9,3]},
                'AB BC CD DE AF BF FC FG CG GH CH DH HE','E',{B:id==='j3-loaded'?6:0,F:12,H:8});
        case 'j7': case 't4':
            // The editor uses single letters. A through L correspond to 1 through 12.
            return truss({A:[0,0],B:[3,0],C:[3,4],D:[6,0],E:[6,4],F:[9,0],
                G:[9,4],H:[12,0],I:[12,4],J:[15,0],K:[15,4],L:[18,0]},
                'AB BD DF FH HJ JL AC BC CD CE CF DE EG FG GI FK HI HK IK JK KL','L',
                id==='j7'?{E:10,I:10}:{E:10,G:10});
        case 's2': case 's2-flat': {
            const model=truss({A:[0,0],B:[10,0],C:[8,6],D:[5,id==='s2'?1.5:0]},'AC CB AD DB','B',{D:1});
            Object.assign(model.joints[2],{support:'roller',rx:1,ry:0});
            return model;
        }
    }
}

export function practiceBeamModel(id:string):Model|undefined {
    switch(id) {
        case 's1': case 's1-wall': case 'l2': case 'l2-edge': case 'm3': {
            const model=structure({A:[0,0],B:[id==='m3'?8:6,0]},['AB'],{A:'pin',B:'roller'});
            if(id==='s1-wall') model.supports[1].angle=0;
            if(id==='m3') model.loads=[{...uniform('AB',2),end:.5},force('AB',.75,12)];
            else if(id.startsWith('l2')) model.loads=[uniform('AB',id==='l2'?20:10)];
            else model.loads=[force('AB',.5,8)];
            return model;
        }
        case 's3': case 's4': case 'm8': case 'm9': case 'm10': {
            const span=structure({A:[0,0],B:[6,0]},['AB'],{A:'pin',B:'roller'});
            if (id==='s4') span.supports[1].angle=45;
            if (id==='s3'||id==='s4') span.loads=[force('AB',1/3,12)];
            if (id==='m8') span.loads=[{...uniform('AB',0),qEnd:-6}];
            if (id==='m9') span.loads=[{...force('AB',.5,0),id:'MC',kind:'moment',mz:-18}];
            if (id==='m10') span.loads=[uniform('AB',2),force('AB',.5,12)];
            return span;
        }
        case 'h6': case 'm11':
            return structure({A:[0,0],B:[4,0],H:[6,0],C:[10,0]},['ABHC'],
                {A:'pin',B:'roller',C:'roller'},'H',[force('AB',.5,12),
                    id==='h6'?force('HC',.5,8):uniform('HC',2)]);
        case 'm4':
            return structure({A:[0,0],B:[6,0],E:[8,0]},['ABE'],{A:'pin',B:'roller'},'',[
                force('AB',1/3,8),{...force('AB',2/3,0),id:'MD',kind:'moment',mz:-12},
                uniform('BE',6),force('BE',1,10)]);
        case 'h5': case 'm7':
            return structure({A:[0,0],C:[3,0],D:[4,0],E:[7,0],F:[8,0],G:[10,0]},
                ['ACDEFG'],{A:'pin',C:'roller',F:'roller',G:'roller'},'DE',[
                    {...force('AC',2/3,0),id:'MB',kind:'moment',mz:-3},force('DE',.5,5),
                    uniform('EF',id==='h5'?2:5),uniform('FG',id==='h5'?2:5)]);
    }
}
