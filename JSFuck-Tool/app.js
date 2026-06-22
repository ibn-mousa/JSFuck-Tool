window._global = window;
var cached = {
    alert: _global.alert.bind(_global),
    eval: _global.eval.bind(_global),
    Function: _global.Function.prototype.constructor.bind(_global),
    postMessage: _global.postMessage.bind(_global),
    setTimeout: _global.setTimeout.bind(_global),
    setInterval: _global.setInterval.bind(_global)
};

var finalResult = "";
var capturedRedirects = [];

window.captureRedirectGlobal = function(url) {
    if (url && typeof url === 'string') {
        if (!url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('//')) {
            try {
                url = new URL(url, window.location.href).href;
            } catch (e) {}
        }
        if (capturedRedirects.indexOf(url) === -1) {
            capturedRedirects.push(url);
        }
    }
};

var mockLocationObj = {
    get href() {
        return window.location.href;
    },
    set href(val) {
        window.captureRedirectGlobal(val);
    },
    assign: function(val) {
        window.captureRedirectGlobal(val);
    },
    replace: function(val) {
        window.captureRedirectGlobal(val);
    },
    reload: function() {},
    toString: function() {
        return window.location.toString();
    }
};

Object.defineProperty(window, 'mockLocation', {
    get: function() {
        return mockLocationObj;
    },
    set: function(val) {
        window.captureRedirectGlobal(val);
    },
    configurable: true
});

document.mockLocation = mockLocationObj;

// Overwrite window.open
var originalOpen = window.open;
window.open = function(url) {
    window.captureRedirectGlobal(url);
    return null;
};

function _poison(o) { 
    o.replace({ name: o.name, arguments: o.args }); 
    
    // Neutralize location assignments and calls in code passed to eval/Function
    if (o.args && o.args[0] && typeof o.args[0] === 'string') {
        o.args[0] = o.args[0]
            .replace(/\blocation\b/g, 'mockLocation')
            .replace(/\['location'\]/g, "['mockLocation']")
            .replace(/\["location"\]/g, '["mockLocation"]');
    }
    
    return o.cached.apply(_global, o.args); 
}

function poison(name, cb) {
    return function (fn) {
        _global[name] = function () {
            var argsStr = Array.prototype.join.call(arguments, ', ');
            
            if (argsStr && !argsStr.includes('[][') && !argsStr.includes('function(p,a,c,k,e,r)')) {
                finalResult = argsStr;
            }
            
            return _poison({
                name: name,
                cached: cached[name],
                replace: typeof fn === 'undefined' ? console.dir.bind(console) : fn,
                args: arguments
            });
        };
        cb && cb();
    }
}

window.Poison = {
    alert: poison('alert'),
    eval: poison('eval'),
    Function: poison('Function', function () { []["filter"]["constructor"] = Function; }),
    postMessage: poison('postMessage'),
    setTimeout: poison('setTimeout'),
    setInterval: poison('setInterval')
};

function formatOutputWithLinks(text) {
    var urlRegex = /(https?:\/\/[^\s"'<>\(\)]+|www\.[^\s"'<>\(\)]+)/g;
    var parts = text.split(urlRegex);
    if (parts.length === 1) {
        var textNode = document.createElement('span');
        textNode.innerText = text;
        return textNode;
    }
    var span = document.createElement('span');
    for (var i = 0; i < parts.length; i++) {
        if (i % 2 === 1) {
            var href = parts[i];
            if (href.startsWith('www.')) {
                href = 'http://' + href;
            }
            var a = document.createElement('a');
            a.href = href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.style.color = '#3498db';
            a.style.textDecoration = 'underline';
            a.style.fontWeight = 'bold';
            a.innerText = parts[i];
            span.appendChild(a);
        } else {
            if (parts[i]) {
                span.appendChild(document.createTextNode(parts[i]));
            }
        }
    }
    return span;
}

var DeobfuscateInput = React.createClass({
    getInitialState: function () { 
        return { 
            data: "",
            isDragging: false
        }; 
    },
    componentDidMount: function () {
        function poisonFn(fnData) {}
        Poison.eval(poisonFn);
        Poison.Function(poisonFn);
        Poison.setTimeout(poisonFn);
        Poison.setInterval(poisonFn);

        this.dragCounter = 0;
        window.addEventListener('dragenter', this.handleWindowDragEnter);
        window.addEventListener('dragleave', this.handleWindowDragLeave);
        window.addEventListener('dragover', this.handleWindowDragOver);
        window.addEventListener('drop', this.handleWindowDrop);
    },
    componentWillUnmount: function () {
        window.removeEventListener('dragenter', this.handleWindowDragEnter);
        window.removeEventListener('dragleave', this.handleWindowDragLeave);
        window.removeEventListener('dragover', this.handleWindowDragOver);
        window.removeEventListener('drop', this.handleWindowDrop);
    },
    handleWindowDragEnter: function (event) {
        event.preventDefault();
        this.dragCounter++;
        if (this.dragCounter === 1) {
            this.setState({ isDragging: true });
        }
    },
    handleWindowDragLeave: function (event) {
        event.preventDefault();
        this.dragCounter--;
        if (this.dragCounter === 0) {
            this.setState({ isDragging: false });
        }
    },
    handleWindowDragOver: function (event) {
        event.preventDefault();
    },
    handleWindowDrop: function (event) {
        event.preventDefault();
        this.dragCounter = 0;
        this.setState({ isDragging: false });
        
        var files = event.dataTransfer.files;
        if (files && files.length > 0) {
            this.handleFile(files[0]);
        }
    },
    handleFile: function (file) {
        var reader = new FileReader();
        var self = this;
        reader.onload = function (e) {
            self.setState({ data: e.target.result });
        };
        reader.readAsText(file);
    },
    handleZoneClick: function () {
        this.refs.fileInput.click();
    },
    handleFileInputChange: function (event) {
        var files = event.target.files;
        if (files && files.length > 0) {
            this.handleFile(files[0]);
        }
    },
    handleChange: function (event) { 
        this.setState({ data: event.target.value }); 
    },
    handleSubmit: function (event) {
        event.preventDefault();
        document.getElementsByClassName('deobfuscateOutput')[0].innerHTML = '';
        finalResult = "";
        capturedRedirects = [];
        
        try { 
            eval(this.state.data); 
            
            var outputElem = document.getElementsByClassName('deobfuscateOutput')[0];
            var childElem = document.createElement('div');
            childElem.setAttribute('class', 'eval');
            
            var textContent = finalResult ? finalResult : "";
            
            if (capturedRedirects.length > 0) {
                if (textContent) {
                    textContent += "\n\n";
                }
                textContent += "Captured Redirect Attempts:\n" + capturedRedirects.join("\n");
            }
            
            if (!textContent) {
                childElem.innerText = "No plain text output captured. Code executed successfully.";
            } else {
                childElem.appendChild(formatOutputWithLinks(textContent));
            }
            
            outputElem.appendChild(childElem);
            
        } catch (err) {
            var outputElem = document.getElementsByClassName('deobfuscateOutput')[0];
            var childElem = document.createElement('div');
            childElem.setAttribute('class', 'Failed');
            childElem.innerHTML = "Error: " + err.message;
            outputElem.appendChild(childElem);
        }
    },
    render: function () {
        var placeholderText = "LIKE: eval(function(p,a,c,k,e,r){  ..([]!+![]]]+![])..  e=String;if(!''.replace(/^/,String)){ while(c--)r[c]=k[c]||c; k=[function(e){return r[e]}];  e=function(){return'\\\\w+'};c=1};  while(c--)if(k[c])p=p.replace(new RegExp('\\\\b'+e(c)+'\\\\b','g'),k[c]);\n  return p\n}('0(\\'1 2!\\');',3,3,'alert|Hello|World'.split('|'),0,{}))";

        var uploadIcon = React.createElement('svg', { viewBox: '0 0 24 24' },
            React.createElement('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', strokeLinecap: 'round', strokeLinejoin: 'round' }),
            React.createElement('polyline', { points: '17 8 12 3 7 8', strokeLinecap: 'round', strokeLinejoin: 'round' }),
            React.createElement('line', { x1: '12', y1: '3', x2: '12', y2: '15', strokeLinecap: 'round', strokeLinejoin: 'round' })
        );

        var dragDropZone = React.createElement('div', { 
            className: 'dragDropZone', 
            onClick: this.handleZoneClick 
        },
            React.createElement('input', {
                type: 'file',
                ref: 'fileInput',
                style: { display: 'none' },
                onChange: this.handleFileInputChange,
                accept: '.js,.txt'
            }),
            uploadIcon,
            React.createElement('span', { className: 'dragDropText' }, 'Drag & drop a JS file here or click to browse')
        );

        var dragOverlay = React.createElement('div', { 
            className: 'dragOverlay' + (this.state.isDragging ? ' active' : '') 
        },
            React.createElement('div', { className: 'dragOverlayContent' },
                React.createElement('div', { className: 'dragOverlayIcon' }, uploadIcon),
                React.createElement('div', { className: 'dragOverlayText' },
                    React.createElement('h2', null, 'Drop the file here'),
                    React.createElement('p', null, 'To load the Javascript code into the tool')
                )
            )
        );

        return React.createElement('div', { className: 'containerPage' },
            dragOverlay,
            React.createElement('h1', { className: 'mainTitle' }, 
                React.createElement('span', { className: 'brandName' }, 'JSFuck-Tool'),
                ' non-alphabet'
            ),
            React.createElement('div', { className: 'deobfuscateWrapper' },
                React.createElement('p', null, 'Enter your obfuscated JavaScript or eval-based code below and click Deobfuscate:'),
                React.createElement('form', { onSubmit: this.handleSubmit },
                    React.createElement('textarea', { 
                        value: this.state.data, 
                        onChange: this.handleChange,
                        placeholder: placeholderText
                    }),
                    dragDropZone,
                    React.createElement('button', { type: 'submit' }, 'Deobfuscate')
                ),
                React.createElement('h3', null, 'Output:'),
                React.createElement('div', { className: 'deobfuscateOutput' }),
                React.createElement('div', { className: 'footerCredits' }, 'Powered by: cyber_m7md')
            ),
            React.createElement('div', { className: 'supportLinkWrapper' },
                React.createElement('span', null, 
                    'For any Edit or suggestion send me on Instagram',
                    React.createElement('br', null),
                    'Link: '
                ),
                React.createElement('a', { href: 'https://lnk.bio/cyb_m7md', target: '_blank', rel: 'noopener noreferrer' }, 'https://lnk.bio/cyb_m7md')
            )
        );
    }
});

ReactDOM.render(React.createElement(DeobfuscateInput), document.getElementById('app'));